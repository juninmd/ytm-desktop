//! Spawning console tools (yt-dlp) from a GUI-subsystem app (#13, #14):
//! no console window flashes on Windows, and every child has a hard deadline
//! so a hung yt-dlp cannot pend a Tauri command forever.

use std::ffi::OsStr;
use std::io::{self, Read};
use std::process::{Command, Output, Stdio};
use std::time::{Duration, Instant};

/// A `Command` that never opens a visible console window on Windows.
pub(crate) fn command(program: impl AsRef<OsStr>) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

/// Runs `cmd` capturing stdout/stderr, killing it when `limit` elapses.
/// Stdout/stderr are drained on helper threads so a chatty child cannot
/// deadlock on a full pipe while we poll `try_wait`.
pub(crate) fn run_with_timeout(cmd: &mut Command, limit: Duration) -> io::Result<Output> {
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = cmd.spawn()?;
    let mut out_pipe = child.stdout.take();
    let mut err_pipe = child.stderr.take();
    let out_thread = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut pipe) = out_pipe.take() {
            let _ = pipe.read_to_end(&mut buf);
        }
        buf
    });
    let err_thread = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut pipe) = err_pipe.take() {
            let _ = pipe.read_to_end(&mut buf);
        }
        buf
    });
    let deadline = Instant::now() + limit;
    loop {
        match child.try_wait()? {
            Some(status) => {
                let stdout = out_thread.join().unwrap_or_default();
                let stderr = err_thread.join().unwrap_or_default();
                return Ok(Output {
                    status,
                    stdout,
                    stderr,
                });
            }
            None => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    let _ = out_thread.join();
                    let _ = err_thread.join();
                    return Err(io::Error::new(
                        io::ErrorKind::TimedOut,
                        format!("processo excedeu o tempo limite de {}s", limit.as_secs()),
                    ));
                }
                std::thread::sleep(Duration::from_millis(50));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn captures_fast_output() {
        #[cfg(windows)]
        let mut cmd = command("cmd");
        #[cfg(windows)]
        cmd.args(["/C", "echo", "hello"]);
        #[cfg(not(windows))]
        let mut cmd = command("echo");
        #[cfg(not(windows))]
        cmd.arg("hello");
        let out = run_with_timeout(&mut cmd, Duration::from_secs(10)).unwrap();
        assert!(
            out.status.success(),
            "stderr: {}",
            String::from_utf8_lossy(&out.stderr)
        );
        assert!(String::from_utf8_lossy(&out.stdout).contains("hello"));
    }

    #[test]
    fn times_out_and_kills_a_sleeping_child() {
        #[cfg(windows)]
        let mut cmd = command("ping");
        #[cfg(windows)]
        cmd.args(["-n", "30", "127.0.0.1"]);
        #[cfg(not(windows))]
        let mut cmd = command("sleep");
        #[cfg(not(windows))]
        cmd.arg("30");
        let started = Instant::now();
        let err = run_with_timeout(&mut cmd, Duration::from_millis(200)).unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::TimedOut);
        assert!(
            started.elapsed() < Duration::from_secs(5),
            "kill should be prompt"
        );
    }
}
