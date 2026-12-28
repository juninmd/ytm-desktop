//! Real audio for the player.
//!
//! YouTube serves audio and video as separate `googlevideo.com` streams, and the
//! URLs are gated behind a per-format signature that changes with the player
//! script. Reimplementing that signing in Rust is a moving target, so this
//! module drives [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) — the tool that
//! exists precisely to keep up with it — to turn a `videoId` into a playable,
//! time-limited URL. The URL is handed to the webview's `<audio>` element, which
//! streams it directly with range requests.
//!
//! yt-dlp is resolved from `$YTM_YTDLP`, then from a `yt-dlp` binary shipped
//! next to the app, then from `PATH`. When none exists the player falls back to
//! the simulated transport instead of failing — see `resolve`.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock, PoisonError};
use std::time::{Duration, Instant};

use crate::process::{command, run_with_timeout};
use crate::single_flight::SingleFlight;

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamInfo {
    /// Direct, time-limited `googlevideo.com` url.
    pub url: String,
    /// Container/ext as reported by yt-dlp (`m4a`, `webm`, …).
    pub ext: String,
    /// Seconds until the url stops working.
    pub expires_in: u64,
    /// The track this stream belongs to, echoed for the caller's bookkeeping.
    pub track_id: String,
    /// True when `url` is a local file path (asset protocol), not a remote url.
    pub local: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolverStatus {
    pub available: bool,
    pub binary: Option<String>,
    /// Human-readable reason when `available` is false.
    pub detail: Option<String>,
}

/// Where the resolver looks for yt-dlp, in priority order.
fn candidates() -> Vec<PathBuf> {
    let mut paths = Vec::new();

    if let Ok(explicit) = std::env::var("YTM_YTDLP")
        && !explicit.is_empty()
    {
        paths.push(PathBuf::from(explicit));
    }

    // Beside the running executable (a bundled sidecar).
    if let Ok(current) = std::env::current_exe()
        && let Some(directory) = current.parent()
    {
        paths.push(directory.join("yt-dlp.exe"));
        paths.push(directory.join("yt-dlp"));
    }

    paths
}

/// How long a "not on PATH" answer is trusted. Looking there starts two processes,
/// and without yt-dlp every play, prefetch and download asked for it again.
const MISS_LIFETIME: Duration = Duration::from_secs(60);

fn find_ytdlp() -> Option<PathBuf> {
    find_ytdlp_trusting(MISS_LIFETIME)
}

fn find_ytdlp_trusting(miss_lifetime: Duration) -> Option<PathBuf> {
    // Once located, the answer does not change for the life of the process, so
    // the `--version` probe (a process spawn) runs at most once.
    if let Some(resolved) = RESOLVED.get() {
        return Some(resolved.clone());
    }

    for candidate in candidates() {
        if candidate.is_file() {
            let _ = RESOLVED.set(candidate.clone());
            return Some(candidate);
        }
    }

    static LAST_MISS: Mutex<Option<Instant>> = Mutex::new(None);
    let path = unless_missed(&LAST_MISS, miss_lifetime, on_path)?;
    let _ = RESOLVED.set(path.clone());
    Some(path)
}

/// PATH: let the OS resolve the bare name.
fn on_path() -> Option<PathBuf> {
    ["yt-dlp", "yt-dlp.exe"]
        .into_iter()
        .find(|name| {
            run_with_timeout(command(name).arg("--version"), Duration::from_secs(5))
                .is_ok_and(|output| output.status.success())
        })
        .map(PathBuf::from)
}

/// Runs `look`, unless it found nothing less than `lifetime` ago. The lock is held
/// meanwhile, so callers that arrive together share one look.
fn unless_missed(
    last_miss: &Mutex<Option<Instant>>,
    lifetime: Duration,
    look: impl FnOnce() -> Option<PathBuf>,
) -> Option<PathBuf> {
    let mut last_miss = last_miss.lock().unwrap_or_else(PoisonError::into_inner);
    if last_miss.is_some_and(|at| at.elapsed() < lifetime) {
        return None;
    }
    let found = look();
    *last_miss = found.is_none().then(Instant::now);
    found
}

/// Remembers the located binary, so the probe runs once.
static RESOLVED: OnceLock<PathBuf> = OnceLock::new();

/// YouTube video ids are exactly 11 URL-safe characters. Rejected early so no
/// other shape can reach a `watch?v=` url.
pub(crate) fn valid_video_id(id: &str) -> bool {
    id.len() == 11
        && id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
}

/// Where the browser-cookie import looks for `yt-dlp` (shared with the
/// resolver, since it is the same binary).
pub(crate) fn yt_dlp() -> Option<PathBuf> {
    find_ytdlp()
}

/// Whether a resolver binary is available. `async` so the `--version` probe
/// that locates it never runs on the UI thread. Always looks again: the user may
/// have just installed it.
#[tauri::command(async)]
pub fn music_resolver_status() -> ResolverStatus {
    match find_ytdlp_trusting(Duration::ZERO) {
        Some(binary) => ResolverStatus {
            available: true,
            binary: Some(binary.to_string_lossy().into_owned()),
            detail: None,
        },
        None => ResolverStatus {
            available: false,
            binary: None,
            detail: Some(
                "yt-dlp não encontrado. Instale-o e deixe no PATH, defina YTM_YTDLP, ou coloque \
                 o binário ao lado do app."
                    .to_string(),
            ),
        },
    }
}

/// Resolves a `videoId` to a directly playable audio url.
///
/// `async` (via `async_runtime`) because it blocks on a `yt-dlp` child process:
/// a synchronous command would stall the webview's event loop for the length of
/// the extraction. A downloaded file wins over the network, so offline playback
/// just works; remote urls are cached until they expire.
#[tauri::command(async)]
pub fn music_stream(app: tauri::AppHandle, track_id: String) -> Result<StreamInfo, String> {
    if let Some(path) = crate::downloads::local_file(&app, &track_id) {
        return Ok(local_stream(&path, track_id));
    }
    cached_or_resolve(&track_id)
}

/// The network stream, skipping the download check. Used as the fallback when a
/// downloaded file cannot be played.
#[tauri::command(async)]
pub fn music_remote_stream(track_id: String) -> Result<StreamInfo, String> {
    cached_or_resolve(&track_id)
}

fn cached_or_resolve(track_id: &str) -> Result<StreamInfo, String> {
    cached_or(track_id, resolve)
}

/// Resolving takes seconds. A click on the track being prefetched waits for that
/// run and takes its url, instead of starting yt-dlp again from zero.
fn cached_or(
    track_id: &str,
    resolve: impl FnOnce(&str) -> Result<StreamInfo, String>,
) -> Result<StreamInfo, String> {
    static RUNS: SingleFlight = SingleFlight::new();

    if let Some(info) = cached(track_id) {
        return Ok(info);
    }
    let _turn = RUNS.enter(track_id);
    if let Some(info) = cached(track_id) {
        return Ok(info);
    }
    let info = resolve(track_id)?;
    remember(&info);
    Ok(info)
}

fn local_stream(path: &std::path::Path, track_id: String) -> StreamInfo {
    StreamInfo {
        url: path.to_string_lossy().into_owned(),
        ext: path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_string(),
        // A local file never expires.
        expires_in: 0,
        track_id,
        local: true,
    }
}

/// Warms the cache for a track the player is likely to reach next. Errors are
/// swallowed: a prefetch is an optimisation, never a failure.
#[tauri::command(async)]
pub fn music_prefetch(app: tauri::AppHandle, track_id: String) -> bool {
    if crate::downloads::local_file(&app, &track_id).is_some() {
        // A downloaded track needs no remote url; if it later fails to play the
        // player resolves the network stream then, paying one extraction.
        return true;
    }
    cached_or_resolve(&track_id).is_ok()
}

/// Drops every cached stream (e.g. after a resolver change).
#[tauri::command]
pub fn music_clear_stream_cache() {
    clear_cache();
}

/// Forgets the cached url of one track: the player calls it when that url stopped
/// working (expired, refused), so the next resolve does not hand it back.
#[tauri::command]
pub fn music_invalidate_stream(track_id: String) {
    if let Ok(mut map) = cache().lock() {
        map.remove(&track_id);
    }
}

/// Clears the resolved-url cache. Also called on sign-out, since the urls are
/// capability-bearing.
pub(crate) fn clear_cache() {
    if let Ok(mut map) = cache().lock() {
        map.clear();
    }
}

struct CachedStream {
    info: StreamInfo,
    /// Unix seconds after which the url must not be reused.
    valid_until: u64,
}

/// googlevideo urls are valid for roughly six hours; keep a safety margin.
const URL_LIFETIME_SECONDS: u64 = 6 * 60 * 60;
const URL_SAFETY_MARGIN_SECONDS: u64 = 5 * 60;

fn cache() -> &'static Mutex<HashMap<String, CachedStream>> {
    static CACHE: OnceLock<Mutex<HashMap<String, CachedStream>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn cached(track_id: &str) -> Option<StreamInfo> {
    let now = crate::auth::now();
    let map = cache().lock().ok()?;
    let entry = map.get(track_id)?;
    if entry.valid_until > now {
        Some(entry.info.clone())
    } else {
        None
    }
}

fn remember(info: &StreamInfo) {
    if let Ok(mut map) = cache().lock() {
        let now = crate::auth::now();
        // Evict what has already expired so the map cannot grow unbounded.
        map.retain(|_, entry| entry.valid_until > now);
        let valid_until = now + URL_LIFETIME_SECONDS - URL_SAFETY_MARGIN_SECONDS;
        map.insert(
            info.track_id.clone(),
            CachedStream {
                info: info.clone(),
                valid_until,
            },
        );
    }
}

/// The line of yt-dlp's stderr that says what went wrong. It may be followed by
/// advice (region blocks end in "You might want to use a VPN…").
pub(crate) fn failure_line(stderr: &str) -> &str {
    let lines = || stderr.lines().filter(|line| !line.trim().is_empty());
    lines()
        .rfind(|line| line.starts_with("ERROR:"))
        .or_else(|| lines().next_back())
        .unwrap_or("erro desconhecido")
}

/// Only what the webview may load (`media-src` in `tauri.conf.json`). Anything
/// else would fail in the player later, after being cached for hours.
fn playable_url(url: &str) -> bool {
    reqwest::Url::parse(url).is_ok_and(|url| {
        url.scheme() == "https"
            && url
                .host_str()
                .is_some_and(|host| host.ends_with(".googlevideo.com"))
    })
}

fn resolve(track_id: &str) -> Result<StreamInfo, String> {
    if !valid_video_id(track_id) {
        return Err("Identificador de faixa inválido.".to_string());
    }

    let binary = find_ytdlp().ok_or_else(|| {
        "yt-dlp não encontrado, então o áudio real não pode ser resolvido.".to_string()
    })?;

    let output = run_with_timeout(
        command(&binary).args([
            "--ignore-config",
            "--no-playlist",
            "--no-warnings",
            "--no-progress",
            "-f",
            "bestaudio[ext=m4a]/bestaudio/best",
            "--print",
            "%(url)s\t%(ext)s",
            &format!("https://music.youtube.com/watch?v={track_id}"),
        ]),
        Duration::from_secs(45),
    )
    .map_err(|error| format!("Falha ao executar yt-dlp: {error}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let detail = failure_line(&stderr);
        return Err(format!("yt-dlp não conseguiu resolver a faixa: {detail}"));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let line = stdout
        .lines()
        .rev()
        .find(|line| line.contains('\t'))
        .ok_or_else(|| "yt-dlp não devolveu uma URL de áudio.".to_string())?;

    let (url, ext) = line
        .split_once('\t')
        .ok_or_else(|| "Resposta inesperada do yt-dlp.".to_string())?;

    if !playable_url(url) {
        return Err("yt-dlp devolveu uma URL inesperada.".to_string());
    }

    Ok(StreamInfo {
        url: url.to_string(),
        ext: ext.trim().to_string(),
        expires_in: URL_LIFETIME_SECONDS,
        track_id: track_id.to_string(),
        local: false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_binary_is_not_looked_for_again_right_away() {
        let last_miss = Mutex::new(None);
        let looks = std::cell::Cell::new(0);
        let look = |found: Option<&str>| {
            looks.set(looks.get() + 1);
            found.map(PathBuf::from)
        };

        assert_eq!(
            unless_missed(&last_miss, MISS_LIFETIME, || look(None)),
            None
        );
        assert_eq!(
            unless_missed(&last_miss, MISS_LIFETIME, || look(None)),
            None
        );
        assert_eq!(looks.get(), 1);

        // Checking the status looks again, and what it finds is remembered.
        let found = unless_missed(&last_miss, Duration::ZERO, || look(Some("yt-dlp")));
        assert_eq!(found, Some(PathBuf::from("yt-dlp")));
        assert_eq!(*last_miss.lock().unwrap(), None);
    }

    /// The cache is process-wide and tests run in parallel: one of them clears it.
    static CACHE_TESTS: Mutex<()> = Mutex::new(());

    fn cache_to_myself() -> std::sync::MutexGuard<'static, ()> {
        CACHE_TESTS
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    #[test]
    fn candidates_include_the_explicit_env_override() {
        // The env var is process-global, so this only asserts the ordering
        // contract: when set, it is tried first.
        let previous = std::env::var("YTM_YTDLP").ok();
        unsafe { std::env::set_var("YTM_YTDLP", "/custom/yt-dlp") };
        let list = candidates();
        unsafe {
            match previous {
                Some(value) => std::env::set_var("YTM_YTDLP", value),
                None => std::env::remove_var("YTM_YTDLP"),
            }
        }
        assert_eq!(
            list.first().map(|path| path.to_string_lossy().into_owned()),
            Some("/custom/yt-dlp".to_string())
        );
    }

    /// Opt-in live check (`YTM_LIVE=1`): resolves a real audio url via yt-dlp.
    #[test]
    fn live_resolver_returns_a_playable_url() {
        if std::env::var("YTM_LIVE").is_err() {
            return;
        }
        let info = music_remote_stream("uSFXOBaqiR8".to_string()).expect("yt-dlp resolves audio");
        assert!(info.url.starts_with("http"));
        assert_eq!(info.track_id, "uSFXOBaqiR8");
        assert!(!info.ext.is_empty());
        assert!(info.url.contains("googlevideo.com"));
        assert!(!info.local);
    }

    #[test]
    fn the_reason_is_kept_when_yt_dlp_adds_advice_after_it() {
        let region = "WARNING: slow\nERROR: [youtube] x: not available in your country\n\
                      You might want to use a VPN or a proxy server\n";
        assert_eq!(
            failure_line(region),
            "ERROR: [youtube] x: not available in your country"
        );
        assert_eq!(failure_line("one\ntwo\n\n"), "two");
        assert_eq!(failure_line(""), "erro desconhecido");
    }

    #[test]
    fn asking_twice_at_once_resolves_once() {
        use std::sync::atomic::{AtomicUsize, Ordering};
        let _cache = cache_to_myself();
        let runs = AtomicUsize::new(0);
        let slow = |track_id: &str| {
            runs.fetch_add(1, Ordering::SeqCst);
            std::thread::sleep(Duration::from_millis(60));
            Ok(StreamInfo {
                url: "https://x.googlevideo.com/once".to_string(),
                ext: "m4a".to_string(),
                expires_in: URL_LIFETIME_SECONDS,
                track_id: track_id.to_string(),
                local: false,
            })
        };
        std::thread::scope(|scope| {
            let asked = [0, 1, 2].map(|_| scope.spawn(|| cached_or("single-flight-test", slow)));
            for answer in asked {
                assert!(answer.join().unwrap().unwrap().url.ends_with("/once"));
            }
        });
        assert_eq!(runs.into_inner(), 1);
    }

    #[test]
    fn a_failed_run_does_not_block_the_next_one() {
        let failed = cached_or("failed-flight-test", |_| Err("sem rede".to_string()));
        assert_eq!(failed.unwrap_err(), "sem rede");
        let again = cached_or("failed-flight-test", |_| Err("ainda sem rede".to_string()));
        assert_eq!(again.unwrap_err(), "ainda sem rede");
    }

    #[test]
    fn only_urls_the_player_may_load_are_accepted() {
        assert!(playable_url(
            "https://rr3---sn-a5mekn.googlevideo.com/videoplayback?id=1"
        ));
        for bad in [
            "http://rr3.googlevideo.com/videoplayback",
            "https://googlevideo.com.example.org/a",
            "https://examplegooglevideo.com/a",
            "httpx://rr3.googlevideo.com/a",
            "http",
        ] {
            assert!(!playable_url(bad), "should reject {bad:?}");
        }
    }

    // The cache is what makes a prefetched next track free; the pure part is
    // worth pinning down without a network call.
    #[test]
    fn a_resolved_stream_is_cached() {
        let _cache = cache_to_myself();
        let key = "cache-key-unit-test";
        assert!(cached(key).is_none(), "cache starts empty for a fresh key");
        remember(&StreamInfo {
            url: "https://x.googlevideo.com/a".to_string(),
            ext: "m4a".to_string(),
            expires_in: URL_LIFETIME_SECONDS,
            track_id: key.to_string(),
            local: false,
        });
        assert_eq!(cached(key).expect("hit").url, "https://x.googlevideo.com/a");

        // A url that stopped working is forgotten alone. Same test as the full
        // clear below: the cache is process-wide and tests run in parallel.
        let other = "cache-key-unit-test-other";
        remember(&StreamInfo {
            track_id: other.to_string(),
            ..cached(key).expect("hit")
        });
        music_invalidate_stream(key.to_string());
        assert!(cached(key).is_none(), "the bad url is gone");
        assert!(cached(other).is_some(), "other tracks keep theirs");

        music_clear_stream_cache();
        assert!(cached(other).is_none(), "clearing drops the entry");
    }
}
