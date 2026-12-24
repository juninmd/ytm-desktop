import { describe, expect, it, vi } from "vitest";
import { createLyricsCache } from "./lyricsCache";
import type { Lyrics, LyricsQuery } from "./music";

const query = (id: string): LyricsQuery => ({ id, title: id, artist: "a", album: "b", duration: 100 });
const lyrics = (text: string): Lyrics => ({ synced: false, source: "test", lines: [{ time: 0, text }] });

describe("lyrics cache", () => {
  it("asks once for a track, even while the first answer is on its way", async () => {
    const fetch = vi.fn(async (q: LyricsQuery) => lyrics(q.id));
    const cache = createLyricsCache(fetch);
    const [a, b] = await Promise.all([cache.load(query("x")), cache.load(query("x"))]);
    expect(a).toBe(b);
    expect(cache.peek("x")).toBe(a);
    await cache.load(query("x"));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("remembers for a while that a track has no lyrics, then tries again", async () => {
    let clock = 0;
    const fetch = vi.fn().mockRejectedValueOnce(new Error("not found")).mockResolvedValue(lyrics("late"));
    const cache = createLyricsCache(fetch, () => clock);
    await expect(cache.load(query("x"))).rejects.toThrow("not found");
    clock = 60_000;
    await expect(cache.load(query("x"))).rejects.toThrow("not found");
    expect(fetch).toHaveBeenCalledTimes(1);
    clock = 121_000;
    expect((await cache.load(query("x"))).lines[0].text).toBe("late");
  });

  it("forgets the oldest track instead of growing for ever", async () => {
    const cache = createLyricsCache(async (q) => lyrics(q.id));
    for (let i = 0; i <= 100; i += 1) await cache.load(query(`t${i}`));
    expect(cache.peek("t0")).toBeUndefined();
    expect(cache.peek("t100")).toBeDefined();
  });
});
