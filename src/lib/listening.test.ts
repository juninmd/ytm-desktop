import { describe, expect, it } from "vitest";
import type { Track } from "../types";
import {
  byDay,
  dayStart,
  follow,
  formatListened,
  recentTracks,
  streak,
  summarise,
  type Listen,
  type Progress,
  type Sample,
} from "./listening";
import { createListeningStore } from "./listeningStore";

const track = (id: string, artist = "Clara", duration = 200): Track => ({
  id,
  title: `Faixa ${id}`,
  artist,
  album: "",
  albumId: "",
  duration,
  year: 0,
  plays: "",
});
const NOW = new Date(2026, 11, 24, 21, 30).getTime();
const HOUR = 3_600_000;
const listen = (id: string, ago: number, seconds = 180, artist?: string): Listen => ({
  track: track(id, artist),
  at: NOW - ago,
  seconds,
});

/** Plays `seconds` of `subject` in quarter-second readings, as the element reports them. */
function play(from: Progress | null, seconds: number, extra: Partial<Sample> = {}, start = 0, at = NOW) {
  let progress = from;
  const rate = extra.rate ?? 1;
  for (let i = 0; i <= seconds * 4; i += 1) {
    progress = follow(progress, {
      track: track("a"),
      token: 1,
      position: start + (i / 4) * rate,
      sounding: true,
      rate,
      now: at + i * 250,
      ...extra,
    });
  }
  return progress;
}

describe("follow", () => {
  it("adds up the time heard", () => {
    expect(play(null, 40)?.seconds).toBeCloseTo(40);
  });

  it("measures wall-clock time at other speeds", () => {
    expect(play(null, 40, { rate: 2 })?.seconds).toBeCloseTo(40);
  });

  it("does not count what a seek jumped over", () => {
    const before = play(null, 10);
    const after = play(before, 10, {}, 150, NOW + 10_250);
    expect(after?.seconds).toBeCloseTo(20, 0);
  });

  it("does not count silence", () => {
    expect(play(null, 40, { sounding: false })?.seconds).toBe(0);
  });

  it("keeps counting when readings come late, as in a hidden window", () => {
    let progress = play(null, 1);
    progress = follow(progress, { track: track("a"), token: 1, position: 9, sounding: true, rate: 1, now: NOW + 9_000 });
    expect(progress?.seconds).toBeCloseTo(9);
  });

  it("dates the listen when the sound starts, not when the track was loaded", () => {
    const loaded = follow(null, { track: track("a"), token: 1, position: 0, sounding: false, rate: 1, now: NOW });
    const heard = play(loaded, 40, {}, 0, NOW + 10 * HOUR);
    expect(heard?.at).toBe(NOW + 10 * HOUR);
    expect(heard?.seconds).toBeCloseTo(40);
  });

  it("starts over on another track, a replay or a loop", () => {
    const heard = play(null, 40);
    const next = { track: track("a"), token: 1, position: 0, sounding: true, rate: 1, now: NOW + 99_000 };
    expect(follow(heard, { ...next, track: track("b") })?.seconds).toBe(0);
    expect(follow(heard, { ...next, token: 2 })?.at).toBe(NOW + 99_000);
    expect(follow(heard, next)?.at).toBe(NOW + 99_000);
    // Going back after a few seconds is still the same listen.
    expect(follow(play(null, 12), next)?.at).toBe(NOW);
  });
});

describe("summarise", () => {
  const log = [
    listen("old", 9 * 24 * HOUR, 600),
    listen("a", 2 * 24 * HOUR, 100, "Kaito"),
    listen("b", 3 * HOUR, 200),
    listen("a", 2 * HOUR, 100, "Kaito"),
    listen("c", HOUR, 300),
  ];

  it("totals the window and compares it with the one before", () => {
    const week = summarise(log, 7, NOW);
    expect(week.seconds).toBe(700);
    expect(week.plays).toBe(4);
    // The log starts nine days ago: too late for a fair comparison with the week before.
    expect(week.previousSeconds).toBeNull();
    expect(summarise([listen("first", 13 * 24 * HOUR, 60), ...log], 7, NOW).previousSeconds).toBe(660);
    expect(week.days.map((day) => day.seconds)).toEqual([0, 0, 0, 0, 100, 0, 600]);
  });

  it("ranks tracks by plays and artists by time", () => {
    const week = summarise(log, 7, NOW);
    expect(week.tracks.map((total) => total.track.id)).toEqual(["a", "c", "b"]);
    expect(week.artists.map((total) => [total.artist, total.seconds])).toEqual([
      ["Clara", 500],
      ["Kaito", 200],
    ]);
    expect(week.peakHour).toBe(20);
  });

  it("is empty without a log", () => {
    const week = summarise([], 7, NOW);
    expect([week.seconds, week.peakHour, week.tracks.length, week.days.length]).toEqual([0, null, 0, 7]);
  });
});

it("counts days in a row, and today is not over yet", () => {
  const day = 24 * HOUR;
  expect(streak([listen("a", 2 * day), listen("a", day), listen("a", 0)], NOW)).toBe(3);
  expect(streak([listen("a", 2 * day), listen("a", day)], NOW)).toBe(2);
  expect(streak([listen("a", 2 * day)], NOW)).toBe(0);
});

it("lists the last tracks once and the last listens by day", () => {
  const log = [listen("a", 26 * HOUR), listen("b", 2 * HOUR), listen("a", HOUR)];
  expect(recentTracks(log, 5).map((item) => item.id)).toEqual(["a", "b"]);
  expect(recentTracks(log, 1)).toHaveLength(1);
  const groups = byDay(log, 10);
  expect(groups.map((group) => group.listens.map((item) => item.track.id))).toEqual([["a", "b"], ["a"]]);
  expect(groups[0].start).toBe(dayStart(NOW));
});

it("formats listened time", () => {
  expect([0, 95, 3600, 13_320].map(formatListened)).toEqual(["0 min", "2 min", "1 h", "3 h 42 min"]);
});

describe("the store", () => {
  const memory = (initial?: string) => {
    let value: string | null = initial ?? null;
    return {
      getItem: () => value,
      setItem: (_key: string, next: string) => void (value = next),
      removeItem: () => void (value = null),
    };
  };
  const run = (store: ReturnType<typeof createListeningStore>, id: string, token: number, seconds: number, at: number) => {
    for (let i = 0; i <= seconds * 4; i += 1) {
      store.record({ track: track(id), token, position: i / 4, sounding: true, rate: 1, now: at + i * 250 });
    }
  };

  it("logs a track once it counts, and one entry per listen", () => {
    const storage = memory();
    const store = createListeningStore(() => storage);
    run(store, "a", 1, 12, NOW); // skipped early
    run(store, "b", 2, 60, NOW + 20_000);
    run(store, "c", 3, 31, NOW + 90_000);
    expect(store.read().map((entry) => [entry.track.id, Math.round(entry.seconds)])).toEqual([
      ["b", 60],
      ["c", 30],
    ]);
    // Reopening the app reads the same log.
    expect(createListeningStore(() => storage).read()).toEqual(store.read());
  });

  it("logs the same track twice when it is played twice", () => {
    const store = createListeningStore(() => memory());
    run(store, "a", 1, 40, NOW);
    run(store, "a", 2, 40, NOW + 60_000);
    expect(store.read()).toHaveLength(2);
  });

  it("clears the log, and what is playing starts again from zero", () => {
    const storage = memory();
    const store = createListeningStore(() => storage);
    run(store, "a", 1, 40, NOW);
    store.clear();
    expect(storage.getItem()).toBeNull();
    store.record({ track: track("a"), token: 1, position: 41, sounding: true, rate: 1, now: NOW + 41_000 });
    expect(store.read()).toEqual([]);
  });

  it("survives a broken or tampered blob", () => {
    expect(createListeningStore(() => memory("{oops")).read()).toEqual([]);
    expect(createListeningStore(() => memory('[null,{"track":{"id":1}},{"at":1}]')).read()).toEqual([]);
    const locked = createListeningStore(() => {
      throw new Error("denied");
    });
    run(locked, "a", 1, 40, NOW);
    expect(locked.read()).toHaveLength(1);
  });
});
