import { describe, expect, it, vi } from "vitest";
import { createDownloadRuns, nameFew } from "./downloadRuns";
import type { DownloadRequest } from "./music";

const track = (id: string): DownloadRequest => ({ id, title: `Faixa ${id}`, artist: "A", album: "B", duration: 1 });

describe("createDownloadRuns", () => {
  it("joins a second request for the same track, wherever it comes from", async () => {
    const finish: Array<() => void> = [];
    const fetch = vi.fn(() => new Promise<null>((resolve) => finish.push(() => resolve(null))));
    let busy: string[] = [];
    const runs = createDownloadRuns(fetch, (ids) => {
      busy = [...ids];
    });

    const collection = runs.runMany([track("a"), track("b")]);
    const row = runs.run(track("a"));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(busy).toEqual(["a"]);

    finish[0]();
    await row;
    await vi.waitFor(() => expect(busy).toEqual(["b"]));
    finish[1]();
    expect(await collection).toEqual([]);
    expect(busy).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("says which tracks failed, keeps going, and lets them be tried again", async () => {
    const fetch = vi.fn(async ({ id }: DownloadRequest) => {
      if (id === "b") throw new Error("indisponível");
      return null;
    });
    const runs = createDownloadRuns(fetch, () => {});

    expect(await runs.runMany([track("a"), track("b"), track("c")])).toEqual([track("b")]);
    expect(await runs.runMany([track("b")])).toEqual([track("b")]);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

it("names a few titles and counts the rest", () => {
  expect(nameFew(["A"])).toEqual({ shown: "A", rest: 0 });
  expect(nameFew(["A", "B", "C", "D", "E"])).toEqual({ shown: "A, B, C", rest: 2 });
});
