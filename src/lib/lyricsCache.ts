import type { Lyrics, LyricsQuery } from "./music";

const LIMIT = 100;
/** Long enough to flip panels and tracks without asking again; short enough to forgive a network blip. */
const FAILURE_MS = 2 * 60 * 1000;

type Failure = { error: unknown; at: number };

/**
 * Lyrics by track id, for the session. It lives outside the panels: closing one
 * does not throw away an answer still on its way, and a track without lyrics is
 * not looked up again every time a panel opens.
 */
export function createLyricsCache(
  fetch: (query: LyricsQuery) => Promise<Lyrics>,
  now: () => number = Date.now,
) {
  const found = new Map<string, Lyrics>();
  const failed = new Map<string, Failure>();
  const pending = new Map<string, Promise<Lyrics>>();

  return {
    /** What is already here, to show without a loading state. */
    peek: (id: string): Lyrics | undefined => found.get(id),

    load(query: LyricsQuery): Promise<Lyrics> {
      const { id } = query;
      const lyrics = found.get(id);
      if (lyrics) return Promise.resolve(lyrics);
      const running = pending.get(id);
      if (running) return running;
      const failure = failed.get(id);
      if (failure && now() - failure.at < FAILURE_MS) return Promise.reject(failure.error);

      const request = fetch(query)
        .then(
          (result) => {
            failed.delete(id);
            put(found, id, result);
            return result;
          },
          (error: unknown) => {
            put(failed, id, { error, at: now() });
            throw error;
          },
        )
        .finally(() => pending.delete(id));
      pending.set(id, request);
      return request;
    },
  };
}

function put<T>(map: Map<string, T>, id: string, value: T): void {
  if (map.size >= LIMIT) map.delete(map.keys().next().value as string);
  map.set(id, value);
}
