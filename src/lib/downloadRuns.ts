import type { DownloadEntry, DownloadRequest } from "./music";

type Fetch = (track: DownloadRequest) => Promise<DownloadEntry | null>;

/**
 * Downloads under way, by track id. It lives above the screens: a track being
 * saved by its collection shows as busy in every list, and asking for it again
 * joins the run instead of starting another.
 */
export function createDownloadRuns(fetch: Fetch, onChange: (ids: ReadonlySet<string>) => void) {
  const running = new Map<string, Promise<DownloadEntry | null>>();
  const changed = () => onChange(new Set(running.keys()));

  const run: Fetch = (track) => {
    const current = running.get(track.id);
    if (current) return current;
    const started = fetch(track).finally(() => {
      running.delete(track.id);
      changed();
    });
    running.set(track.id, started);
    changed();
    return started;
  };

  return {
    run,
    /** One after the other; a failure does not stop the rest. Returns the tracks that failed. */
    async runMany(tracks: DownloadRequest[]): Promise<DownloadRequest[]> {
      const failed: DownloadRequest[] = [];
      for (const track of tracks) {
        try {
          await run(track);
        } catch {
          failed.push(track);
        }
      }
      return failed;
    },
  };
}

/** Titles for a notice, which has room for a few. */
export function nameFew(titles: string[], limit = 3): { shown: string; rest: number } {
  return { shown: titles.slice(0, limit).join(", "), rest: Math.max(0, titles.length - limit) };
}
