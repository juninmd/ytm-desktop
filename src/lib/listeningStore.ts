import type { Track } from "../types";
import { counts, follow, MAX_LISTENS, type Listen, type Progress, type Sample } from "./listening";

const STORAGE_KEY = "ytm-desktop:listening";
/** The listen in progress is saved this often, so closing the app loses little. */
const SAVE_EVERY_SECONDS = 15;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The blob is user-writable, so only known shapes are trusted. */
function parse(raw: string | null): Listen[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry): Listen[] => {
      const { track, at, seconds } = (entry ?? {}) as Partial<Listen>;
      if (!track || typeof track.id !== "string" || typeof track.title !== "string") return [];
      if (!Number.isFinite(at) || !Number.isFinite(seconds)) return [];
      const text = (key: keyof Track) => (typeof track[key] === "string" ? (track[key] as string) : "");
      const number = (key: keyof Track) => (Number.isFinite(track[key]) ? (track[key] as number) : 0);
      return [
        {
          at: at as number,
          seconds: seconds as number,
          track: {
            id: track.id,
            title: track.title,
            artist: text("artist"),
            album: text("album"),
            albumId: text("albumId"),
            plays: text("plays"),
            duration: number("duration"),
            year: number("year"),
            thumbnail: text("thumbnail") || undefined,
          },
        },
      ];
    });
  } catch {
    return [];
  }
}

/** The listening log: fed by the player, read by the views, saved in this computer only. */
export function createListeningStore(storage: () => Store) {
  let log: Listen[] | null = null;
  let progress: Progress | null = null;
  let saved = 0;
  const listeners = new Set<() => void>();

  const read = (): Listen[] => {
    if (log === null) {
      try {
        log = parse(storage().getItem(STORAGE_KEY));
      } catch {
        log = [];
      }
    }
    return log;
  };

  const write = (next: Listen[]) => {
    log = next;
    try {
      if (next.length === 0) storage().removeItem(STORAGE_KEY);
      else storage().setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Private mode or quota: the log still works until the app closes.
    }
    for (const listener of listeners) listener();
  };

  /** Adds the listen in progress to the log, or updates it when already there. */
  const save = () => {
    if (!progress || progress.seconds <= saved || !counts(progress.seconds, progress.track.duration)) return;
    const { track, at, seconds } = progress;
    const entries = read();
    const last = entries[entries.length - 1];
    const past = saved > 0 && last?.at === at && last.track.id === track.id ? entries.slice(0, -1) : entries;
    saved = seconds;
    write([...past, { track, at, seconds }].slice(-MAX_LISTENS));
  };

  return {
    read,
    save,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    record(sample: Sample) {
      const next = follow(progress, sample);
      if (!next || !progress || next.key !== progress.key || next.at !== progress.at) {
        save();
        saved = 0;
      }
      progress = next;
      if (progress && (saved === 0 || !sample.sounding || progress.seconds - saved >= SAVE_EVERY_SECONDS)) save();
    },
    clear() {
      // What is playing now starts counting again from zero.
      progress = null;
      saved = 0;
      write([]);
    },
  };
}

export const listeningStore = createListeningStore(() => window.localStorage);
