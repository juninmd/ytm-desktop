import { describe, expect, it } from "vitest";
import type { View } from "../types";
import { canGo, currentEntry, filterSearch, go, openSearch, search, startHistory, visit } from "./viewHistory";

const HOME: View = { kind: "home" };
const album = (id: string): View => ({ kind: "album", id });

describe("view history", () => {
  it("goes back and forward to where each page was left", () => {
    let history = visit(startHistory(HOME), album("a"), 600);
    expect(currentEntry(history)).toEqual({ view: album("a"), query: "", filter: "all", scroll: 0 });
    history = go(history, -1, 120);
    expect(currentEntry(history)).toEqual({ view: HOME, query: "", filter: "all", scroll: 600 });
    history = go(history, 1, 0);
    expect(currentEntry(history)).toEqual({ view: album("a"), query: "", filter: "all", scroll: 120 });
  });

  it("returns to the search that led to a page, and then to the page under it", () => {
    let history = search(startHistory(HOME), "volt", 250);
    history = filterSearch(search(history, "voltagem", 0), "songs");
    history = visit(history, album("a"), 40);
    expect(currentEntry(history).query).toBe("");
    history = go(history, -1, 0);
    expect(currentEntry(history)).toEqual({ view: HOME, query: "voltagem", filter: "songs", scroll: 40 });
    history = go(history, -1, 0);
    expect(currentEntry(history)).toEqual({ view: HOME, query: "", filter: "all", scroll: 250 });
  });

  it("clearing the search goes back to the page where it was scrolled", () => {
    const history = search(search(startHistory(album("a")), "sal", 90), "", 0);
    expect(history).toEqual({ entries: [{ view: album("a"), query: "", filter: "all", scroll: 90 }], index: 0 });
  });

  it("opens an artist's results on top of the search being read", () => {
    let history = search(startHistory(HOME), "faixa", 0);
    history = openSearch(history, "Clara", 80);
    expect(currentEntry(history)).toMatchObject({ query: "Clara", scroll: 0 });
    expect(currentEntry(go(history, -1, 0))).toMatchObject({ query: "faixa", scroll: 80 });
    expect(openSearch(history, "Clara", 0)).toBe(history);
  });

  it("forgets the pages ahead when the search changes", () => {
    let history = visit(search(startHistory(HOME), "faixa", 0), album("a"), 0);
    history = go(history, -1, 0);
    expect(canGo(search(history, "faixa", 0), 1)).toBe(true);
    expect(canGo(search(history, "faixas", 0), 1)).toBe(false);
  });

  it("drops what was ahead when a new page opens", () => {
    let history = visit(visit(startHistory(HOME), album("a"), 0), album("b"), 0);
    history = visit(go(history, -1, 0), album("c"), 0);
    expect(history.entries.map((entry) => entry.view)).toEqual([HOME, album("a"), album("c")]);
    expect(canGo(history, 1)).toBe(false);
  });

  it("does nothing past either end", () => {
    const history = startHistory(HOME);
    expect(canGo(history, -1)).toBe(false);
    expect(go(history, -1, 10)).toBe(history);
    expect(go(history, 1, 10)).toBe(history);
  });

  it("does not pile up copies of the page already open", () => {
    let history = visit(startHistory(HOME), album("a"), 0);
    history = visit(history, album("a"), 300);
    expect(history.entries).toHaveLength(2);
    expect(currentEntry(history).scroll).toBe(0);
  });

  it("leaves a search when its own page is chosen", () => {
    const searching = search(startHistory(HOME), "sal", 0);
    const history = visit(searching, HOME, 0);
    expect(currentEntry(history).query).toBe("");
    expect(currentEntry(go(history, -1, 0)).query).toBe("sal");
  });

  it("forgets the oldest pages after a long session", () => {
    let history = startHistory(HOME);
    for (let i = 0; i < 80; i += 1) history = visit(history, album(String(i)), 0);
    expect(history.entries).toHaveLength(50);
    expect(currentEntry(history).view).toEqual(album("79"));
  });
});
