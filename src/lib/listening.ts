import type { Track } from "../types";

/**
 * What the user listened to, kept on this computer only. Everything here is pure:
 * `follow` turns the player's playhead into listened time, the rest reads the log.
 */
export type Listen = {
  track: Track;
  /** When the sound started, in epoch ms. */
  at: number;
  /** Seconds of sound actually heard, skipped parts excluded. */
  seconds: number;
};

/** Over 80 a day for the two months the 30-day comparison needs; about 1.5 MB. */
export const MAX_LISTENS = 5000;

/** The same rule music services use: half the track, or half a minute. */
export function counts(seconds: number, duration: number): boolean {
  return seconds >= 30 || (duration > 0 && seconds >= duration / 2);
}

export type Sample = {
  track: Track | null;
  /** Changes whenever playback starts over, even on the same track. */
  token: number;
  position: number;
  /** Real sound is coming out right now. */
  sounding: boolean;
  rate: number;
  now: number;
};

export type Progress = Listen & { key: string; position: number; seen: number };

/** Slack for a late `timeupdate`; anything ahead of the clock by more is a seek. */
const LATE_SECONDS = 0.75;

/** Folds one playhead reading into the listen in progress. */
export function follow(progress: Progress | null, sample: Sample): Progress | null {
  const { track, position, now } = sample;
  if (!track) return null;
  const key = `${sample.token}:${track.id}`;
  // Repeat one loops without a new token: back at the start after a counted listen is a new one.
  const looped =
    progress !== null && position < 3 && progress.position > position + 10 && counts(progress.seconds, track.duration);
  if (!progress || progress.key !== key || looped) {
    return { key, track, at: now, seconds: 0, position, seen: now };
  }
  const moved = (position - progress.position) / sample.rate;
  const elapsed = (now - progress.seen) / 1000;
  const heard = sample.sounding && moved > 0 && moved <= elapsed + LATE_SECONDS ? moved : 0;
  // A track may sit paused for hours before it plays: the listen starts with the sound.
  const at = progress.seconds === 0 ? progress.seen : progress.at;
  return { ...progress, track, at, position, seconds: progress.seconds + heard, seen: now };
}

/** Local midnight, `daysAgo` days before `now` (calendar days, so DST is safe). */
export function dayStart(now: number, daysAgo = 0): number {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(0, 0, 0, 0); // last: midnight itself may not exist on the day in between
  return date.getTime();
}

export type TrackTotal = { track: Track; plays: number; seconds: number };
export type ArtistTotal = { artist: string; plays: number; seconds: number };
export type Summary = {
  seconds: number;
  plays: number;
  /** Seconds in the same number of days just before; `null` when the log does not go back that far. */
  previousSeconds: number | null;
  /** One entry per day, oldest first, today last. */
  days: { start: number; seconds: number }[];
  tracks: TrackTotal[];
  artists: ArtistTotal[];
  /** The hour of the day with the most listening. */
  peakHour: number | null;
};

/** Totals for the last `length` days, today included. */
export function summarise(log: readonly Listen[], length: number, now: number): Summary {
  const from = dayStart(now, length - 1);
  const before = dayStart(now, length * 2 - 1);
  const days = Array.from({ length }, (_, index) => ({ start: dayStart(now, length - 1 - index), seconds: 0 }));
  const dayIndex = new Map(days.map((day, index) => [day.start, index]));
  const tracks = new Map<string, TrackTotal>();
  const artists = new Map<string, ArtistTotal>();
  const hours = new Array<number>(24).fill(0);
  let seconds = 0;
  let plays = 0;
  let previous = 0;

  for (const listen of log) {
    if (listen.at < from || listen.at > now) {
      if (listen.at >= before && listen.at < from) previous += listen.seconds;
      continue;
    }
    seconds += listen.seconds;
    plays += 1;
    const day = dayIndex.get(dayStart(listen.at));
    if (day !== undefined) days[day].seconds += listen.seconds;
    hours[new Date(listen.at).getHours()] += listen.seconds;

    const total = tracks.get(listen.track.id) ?? { track: listen.track, plays: 0, seconds: 0 };
    // The newest copy of the track wins: it has the freshest cover url.
    tracks.set(listen.track.id, { track: listen.track, plays: total.plays + 1, seconds: total.seconds + listen.seconds });
    if (listen.track.artist) {
      const artist = artists.get(listen.track.artist) ?? { artist: listen.track.artist, plays: 0, seconds: 0 };
      artists.set(artist.artist, { ...artist, plays: artist.plays + 1, seconds: artist.seconds + listen.seconds });
    }
  }

  const peak = Math.max(...hours);
  // A log that starts halfway through the earlier window would make any week look like a record.
  const covered = log.length > 0 && log[0].at < dayStart(now, length * 2 - 2);
  return {
    seconds,
    plays,
    previousSeconds: covered && previous > 0 ? previous : null,
    days,
    tracks: [...tracks.values()].sort((a, b) => b.plays - a.plays || b.seconds - a.seconds),
    artists: [...artists.values()].sort((a, b) => b.seconds - a.seconds),
    peakHour: peak > 0 ? hours.indexOf(peak) : null,
  };
}

/** Days in a row with music, up to today; a day still without any does not break it. */
export function streak(log: readonly Listen[], now: number): number {
  const heard = new Set(log.map((listen) => dayStart(listen.at)));
  let days = 0;
  for (let ago = heard.has(dayStart(now)) ? 0 : 1; heard.has(dayStart(now, ago)); ago += 1) days += 1;
  return days;
}

/** The last tracks heard, newest first, each one once. */
export function recentTracks(log: readonly Listen[], limit: number): Track[] {
  const seen = new Map<string, Track>();
  for (let i = log.length - 1; i >= 0 && seen.size < limit; i -= 1) {
    if (!seen.has(log[i].track.id)) seen.set(log[i].track.id, log[i].track);
  }
  return [...seen.values()];
}

/** The last `limit` listens, newest first, split by day. */
export function byDay(log: readonly Listen[], limit: number): { start: number; listens: Listen[] }[] {
  const groups: { start: number; listens: Listen[] }[] = [];
  for (const listen of log.slice(-limit).reverse()) {
    const start = dayStart(listen.at);
    const last = groups[groups.length - 1];
    if (last?.start === start) last.listens.push(listen);
    else groups.push({ start, listens: [listen] });
  }
  return groups;
}

/** `13320` -> `3 h 42 min`. */
export function formatListened(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}
