//! One worker per key. yt-dlp takes seconds, so the same track is easily asked
//! for twice before the first run ends (a prefetch and then the click). The
//! second caller waits its turn and finds what the first one left behind.

use std::collections::BTreeSet;
use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};

pub(crate) struct SingleFlight {
    busy: Mutex<BTreeSet<String>>,
    freed: Condvar,
}

impl SingleFlight {
    pub(crate) const fn new() -> Self {
        Self {
            busy: Mutex::new(BTreeSet::new()),
            freed: Condvar::new(),
        }
    }

    /// Blocks until nobody else works on `key`. The caller must look again for
    /// a finished result before starting: the previous turn may have left one.
    pub(crate) fn enter(&self, key: &str) -> Turn<'_> {
        let mut busy = self
            .freed
            .wait_while(self.lock(), |busy| busy.contains(key))
            .unwrap_or_else(PoisonError::into_inner);
        busy.insert(key.to_string());
        Turn {
            flight: self,
            key: key.to_string(),
        }
    }

    fn lock(&self) -> MutexGuard<'_, BTreeSet<String>> {
        self.busy.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Held while working on a key; dropping it lets the next caller in.
pub(crate) struct Turn<'a> {
    flight: &'a SingleFlight,
    key: String,
}

impl Drop for Turn<'_> {
    fn drop(&mut self) {
        self.flight.lock().remove(&self.key);
        self.flight.freed.notify_all();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::time::Duration;

    /// Runs one worker per key at the same time and returns the most that were
    /// inside their turn at once.
    fn most_at_once(keys: &[&str]) -> usize {
        let flight = SingleFlight::new();
        let (inside, most) = (AtomicUsize::new(0), AtomicUsize::new(0));
        std::thread::scope(|scope| {
            for key in keys {
                scope.spawn(|| {
                    let _turn = flight.enter(key);
                    most.fetch_max(inside.fetch_add(1, Ordering::SeqCst) + 1, Ordering::SeqCst);
                    std::thread::sleep(Duration::from_millis(40));
                    inside.fetch_sub(1, Ordering::SeqCst);
                });
            }
        });
        most.into_inner()
    }

    #[test]
    fn the_same_key_takes_turns() {
        assert_eq!(most_at_once(&["a", "a", "a"]), 1);
    }

    #[test]
    fn different_keys_do_not_wait_for_each_other() {
        assert!(most_at_once(&["a", "b", "c"]) > 1);
    }
}
