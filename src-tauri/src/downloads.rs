//! Offline downloads.
//!
//! A played track is streamed from `googlevideo`; downloading it once lets the
//! player work without a network. The audio is fetched with the same `yt-dlp`
//! the stream resolver uses, written under the app data directory
//! (`downloads/<videoId>.<ext>`), and recorded in a small `index.json` so the
//! library and the player can find it.
//!
//! Three invariants matter here:
//!
//! * **One writer.** The index is read-modify-written under a process lock and
//!   replaced atomically, so two downloads cannot lose each other's entries.
//! * **One yt-dlp per track.** Two of them would write to the same file, so a
//!   second request waits for the first and takes its result.
//! * **Confined paths.** `index.json` is a user-writable file, so every path it
//!   yields is re-checked to be inside `downloads/` before it is played or
//!   deleted.
//!
//! The webview reaches a file through Tauri's asset protocol
//! (`convertFileSrc`), which is why `tauri.conf.json` enables that protocol for
//! `$APPDATA/downloads/**` and the CSP allows `asset:` in `media-src`.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

use crate::process::{command, run_with_timeout};
use crate::single_flight::SingleFlight;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DownloadEntry {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration: f64,
    /// Absolute path of the downloaded audio file.
    pub file: String,
    pub bytes: u64,
    pub downloaded_at: u64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadRequest {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration: f64,
}

/// The downloads directory (not created — read paths must not have side effects).
fn downloads_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|error| format!("Diretório de dados indisponível: {error}"))?
        .join("downloads"))
}

fn ensure_downloads_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = downloads_dir(app)?;
    std::fs::create_dir_all(&dir).map_err(|error| format!("Não criei {dir:?}: {error}"))?;
    Ok(dir)
}

fn index_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(downloads_dir(app)?.join("index.json"))
}

fn index_lock() -> &'static Mutex<()> {
    static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| Mutex::new(()))
}

fn load_index(app: &AppHandle) -> Vec<DownloadEntry> {
    let Ok(path) = index_file(app) else {
        return Vec::new();
    };
    let Ok(raw) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

/// Writes the index through a temp file, so a crash cannot leave it truncated.
fn save_index(app: &AppHandle, entries: &[DownloadEntry]) -> Result<(), String> {
    let path = index_file(app)?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("Não criei {parent:?}: {error}"))?;
    }
    let raw = serde_json::to_string_pretty(entries)
        .map_err(|error| format!("Não serialisei o índice: {error}"))?;

    let temp = path.with_extension("json.tmp");
    std::fs::write(&temp, raw).map_err(|error| format!("Não escrevi {temp:?}: {error}"))?;
    // `rename` replaces the destination atomically on every supported platform,
    // so a reader always sees a complete file.
    std::fs::rename(&temp, &path).map_err(|error| format!("Não gravei {path:?}: {error}"))?;
    Ok(())
}

/// A path from the index, but only when it really lives in `downloads/`.
/// `index.json` is user-writable, so it must not be able to name any other file.
fn confined_file(app: &AppHandle, entry: &DownloadEntry) -> Option<PathBuf> {
    confined_to(&downloads_dir(app).ok()?, entry)
}

fn confined_to(dir: &Path, entry: &DownloadEntry) -> Option<PathBuf> {
    let path = PathBuf::from(&entry.file).canonicalize().ok()?;
    (path.starts_with(dir.canonicalize().ok()?) && path.is_file()).then_some(path)
}

/// Enough of an id check to reject anything that is not a real video id before
/// it reaches the watch url (see `stream::valid_video_id`).
fn valid_id(id: &str) -> bool {
    crate::stream::valid_video_id(id)
}

/// The downloaded file for a track, when it exists and is inside `downloads/`.
pub(crate) fn local_file(app: &AppHandle, track_id: &str) -> Option<PathBuf> {
    let index = load_index(app);
    let entry = index.iter().find(|entry| entry.id == track_id)?;
    confined_file(app, entry)
}

/// Files of one track in `dir`. The stem of a stray `<id>.m4a.part` is
/// `<id>.m4a`, so it is not one of them.
fn audio_files(dir: &Path, id: &str) -> Result<Vec<PathBuf>, String> {
    Ok(std::fs::read_dir(dir)
        .map_err(|error| format!("Não li {dir:?}: {error}"))?
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| path.file_stem().and_then(|stem| stem.to_str()) == Some(id))
        .collect())
}

/// Best effort: a file that cannot be removed must not stop a download.
fn remove_audio(dir: &Path, id: &str) {
    for path in audio_files(dir, id).unwrap_or_default() {
        let _ = std::fs::remove_file(path);
    }
}

/// Runs yt-dlp for a track that is not in the index and returns its audio file.
fn fetch_audio(binary: &Path, dir: &Path, id: &str) -> Result<PathBuf, String> {
    // The app may have been closed halfway through this download. YouTube does not
    // always offer the same format, and between a cut `<id>.webm` and a whole
    // `<id>.m4a` nothing would say which one is the track.
    remove_audio(dir, id);

    let output = run_with_timeout(
        command(binary).current_dir(dir).args([
            "--ignore-config",
            "--no-playlist",
            "--no-progress",
            "--no-warnings",
            "--no-part",
            "-f",
            "bestaudio[ext=m4a]/bestaudio/best",
            "-o",
            "%(id)s.%(ext)s",
            &format!("https://music.youtube.com/watch?v={id}"),
        ]),
        Duration::from_secs(600),
    )
    .map_err(|error| format!("Falha ao executar yt-dlp: {error}"))?;

    if !output.status.success() {
        remove_audio(dir, id);
        let stderr = String::from_utf8_lossy(&output.stderr);
        let detail = crate::stream::failure_line(&stderr);
        return Err(format!("O download falhou: {detail}"));
    }

    audio_files(dir, id)?
        .pop()
        .ok_or_else(|| "O yt-dlp não produziu um arquivo de áudio.".to_string())
}

/// Downloads a track's audio, or returns the existing download.
#[tauri::command(async)]
pub fn music_download(app: AppHandle, track: DownloadRequest) -> Result<DownloadEntry, String> {
    if !valid_id(&track.id) {
        return Err("Identificador de faixa inválido.".to_string());
    }

    // "Download collection" and the button of one of its tracks may ask for the
    // same track: the second waits here and then finds the entry of the first.
    static RUNS: SingleFlight = SingleFlight::new();
    let _turn = RUNS.enter(&track.id);

    if let Some(entry) = load_index(&app)
        .into_iter()
        .find(|entry| entry.id == track.id && confined_file(&app, entry).is_some())
    {
        return Ok(entry);
    }

    let binary = crate::stream::yt_dlp().ok_or_else(|| {
        "yt-dlp não encontrado; não consigo baixar para ouvir offline.".to_string()
    })?;
    let dir = ensure_downloads_dir(&app)?;

    let file = fetch_audio(&binary, &dir, &track.id)?;

    let entry = DownloadEntry {
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        file: file.to_string_lossy().into_owned(),
        bytes: std::fs::metadata(&file).map(|meta| meta.len()).unwrap_or(0),
        downloaded_at: crate::auth::now(),
    };

    // Re-read under the lock so a concurrent download's entry is not lost.
    let _guard = index_lock()
        .lock()
        .map_err(|_| "Índice ocupado.".to_string())?;
    let mut index = load_index(&app);
    upsert(&mut index, entry.clone());
    save_index(&app, &index)?;
    Ok(entry)
}

/// Everything downloaded, with entries whose file vanished pruned away.
#[tauri::command]
pub fn music_downloads(app: AppHandle) -> Vec<DownloadEntry> {
    let Ok(_guard) = index_lock().lock() else {
        return load_index(&app);
    };
    let mut index = load_index(&app);
    let before = index.len();
    index.retain(|entry| confined_file(&app, entry).is_some());
    if index.len() != before {
        let _ = save_index(&app, &index);
    }
    index.sort_by_key(|entry| std::cmp::Reverse(entry.downloaded_at));
    index
}

/// Removes a download: the file first, then the index entry. A path the index
/// names but that is not inside `downloads/` is dropped without being touched.
#[tauri::command]
pub fn music_delete_download(app: AppHandle, track_id: String) -> Result<(), String> {
    let _guard = index_lock()
        .lock()
        .map_err(|_| "Índice ocupado.".to_string())?;
    let mut index = load_index(&app);
    if let Some(position) = index.iter().position(|entry| entry.id == track_id) {
        let entry = index.remove(position);
        if let Some(path) = confined_file(&app, &entry)
            && let Err(error) = std::fs::remove_file(&path)
            && error.kind() != std::io::ErrorKind::NotFound
        {
            return Err(format!("Não removi {path:?}: {error}"));
        }
    }
    save_index(&app, &index)
}

/// Replaces the entry for the same track, keeping the index one row per track.
fn upsert(index: &mut Vec<DownloadEntry>, entry: DownloadEntry) {
    index.retain(|existing| existing.id != entry.id);
    index.push(entry);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(id: &str, at: u64) -> DownloadEntry {
        DownloadEntry {
            id: id.to_string(),
            title: id.to_string(),
            artist: "Artist".to_string(),
            album: "Album".to_string(),
            duration: 100.0,
            file: format!("/tmp/{id}.m4a"),
            bytes: 10,
            downloaded_at: at,
        }
    }

    #[test]
    fn index_round_trips_through_json_the_ui_can_read() {
        let raw = serde_json::to_string(&vec![entry("a", 1)]).unwrap();
        assert!(
            raw.contains("\"downloadedAt\""),
            "camelCase for the webview"
        );
        let back: Vec<DownloadEntry> = serde_json::from_str(&raw).unwrap();
        assert_eq!(back[0].id, "a");
    }

    #[test]
    fn upsert_keeps_one_row_per_track() {
        let mut index = vec![entry("a", 1), entry("b", 1)];
        upsert(&mut index, entry("a", 2));
        assert_eq!(index.len(), 2);
        assert_eq!(
            index
                .iter()
                .find(|item| item.id == "a")
                .unwrap()
                .downloaded_at,
            2
        );
    }

    #[test]
    fn only_real_video_ids_are_accepted() {
        assert!(valid_id("uSFXOBaqiR8"));
        assert!(valid_id("a-b_c123456"));
        for bad in [
            "",
            "short",
            "way-too-long-identifier",
            "../../etc/passwd",
            "-x",
        ] {
            assert!(!valid_id(bad), "should reject {bad:?}");
        }
    }

    /// An empty directory of its own, removed at the end of the test.
    struct Dir(PathBuf);

    impl Dir {
        fn new(name: &str) -> Self {
            let path =
                std::env::temp_dir().join(format!("ytm-downloads-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&path);
            std::fs::create_dir_all(&path).unwrap();
            Self(path)
        }

        fn write(&self, name: &str, content: &str) -> PathBuf {
            let path = self.0.join(name);
            std::fs::write(&path, content).unwrap();
            path
        }
    }

    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn a_partial_file_is_never_taken_for_the_download() {
        let dir = Dir::new("partial");
        dir.write("uSFXOBaqiR8.m4a.part", "cut");
        assert!(audio_files(&dir.0, "uSFXOBaqiR8").unwrap().is_empty());
        let whole = dir.write("uSFXOBaqiR8.m4a", "whole");
        assert_eq!(audio_files(&dir.0, "uSFXOBaqiR8").unwrap(), [whole]);
    }

    #[test]
    fn the_index_cannot_name_a_file_outside_the_downloads() {
        let dir = Dir::new("inside");
        let other = Dir::new("outside");
        let mut item = entry("a", 1);
        item.file = dir.write("a.m4a", "x").to_string_lossy().into_owned();
        assert!(confined_to(&dir.0, &item).is_some());
        item.file = other.write("a.m4a", "x").to_string_lossy().into_owned();
        assert!(confined_to(&dir.0, &item).is_none());
        item.file = dir.0.to_string_lossy().into_owned();
        assert!(confined_to(&dir.0, &item).is_none(), "a folder is no file");
    }

    /// A stand-in for yt-dlp that runs `script` in the downloads directory.
    #[cfg(unix)]
    fn fake_yt_dlp(dir: &Dir, script: &str) -> PathBuf {
        use std::os::unix::fs::PermissionsExt;
        let binary = dir.write("yt-dlp", &format!("#!/bin/sh\n{script}\n"));
        std::fs::set_permissions(&binary, std::fs::Permissions::from_mode(0o755)).unwrap();
        binary
    }

    #[cfg(unix)]
    #[test]
    fn a_cut_file_from_before_is_not_taken_for_the_track() {
        let (tools, dir) = (Dir::new("cut-tools"), Dir::new("cut"));
        let binary = fake_yt_dlp(&tools, "printf whole > uSFXOBaqiR8.m4a");
        dir.write("uSFXOBaqiR8.webm", "cut");
        let file = fetch_audio(&binary, &dir.0, "uSFXOBaqiR8").unwrap();
        assert_eq!(std::fs::read_to_string(file).unwrap(), "whole");
        assert_eq!(audio_files(&dir.0, "uSFXOBaqiR8").unwrap().len(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn a_failed_download_leaves_nothing_and_says_why() {
        let (tools, dir) = (Dir::new("fail-tools"), Dir::new("fail"));
        let binary = fake_yt_dlp(
            &tools,
            "printf cut > uSFXOBaqiR8.m4a; echo 'ERROR: not available' >&2; echo 'Try a VPN' >&2; exit 1",
        );
        let error = fetch_audio(&binary, &dir.0, "uSFXOBaqiR8").unwrap_err();
        assert_eq!(error, "O download falhou: ERROR: not available");
        assert!(audio_files(&dir.0, "uSFXOBaqiR8").unwrap().is_empty());
    }
}
