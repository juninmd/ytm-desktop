import type { SearchFilter } from "../hooks/useCatalog";
import type { View } from "../types";

/**
 * Where the user has been, the way a browser keeps it: going somewhere new drops
 * what was ahead. Each entry remembers the search over the page (with its tab)
 * and how far it was scrolled, so "back" returns to the same place and not to the top.
 */
export type HistoryEntry = { view: View; query: string; filter: SearchFilter; scroll: number };
export type ViewHistory = { entries: HistoryEntry[]; index: number };

const MAX_ENTRIES = 50;

const page = (view: View, query = ""): HistoryEntry => ({ view, query, filter: "all", scroll: 0 });

export const startHistory = (view: View): ViewHistory => ({
  entries: [page(view)],
  index: 0,
});

export const currentEntry = (history: ViewHistory): HistoryEntry => history.entries[history.index];
export const canGo = (history: ViewHistory, delta: 1 | -1): boolean =>
  history.entries[history.index + delta] !== undefined;

function sameView(a: View, b: View): boolean {
  return a.kind === b.kind && ("id" in a ? a.id : "") === ("id" in b ? b.id : "");
}

/** Rewrites the page being shown (its search, or how far it is scrolled). */
function updateCurrent(history: ViewHistory, patch: Partial<HistoryEntry>): ViewHistory {
  const entries = history.entries.slice();
  entries[history.index] = { ...entries[history.index], ...patch };
  return { ...history, entries };
}

/** Adds a page after the current one, dropping what was ahead. */
function push(history: ViewHistory, entry: HistoryEntry): ViewHistory {
  const entries = [...history.entries.slice(0, history.index + 1), entry].slice(-MAX_ENTRIES);
  return { entries, index: entries.length - 1 };
}

/** Opens `view`, leaving the current page `scroll` pixels down. */
export function visit(history: ViewHistory, view: View, scroll: number): ViewHistory {
  const here = currentEntry(history);
  // Clicking the page that is already open goes to its top instead of piling up copies.
  if (sameView(here.view, view) && here.query === "") return updateCurrent(history, { scroll: 0 });
  const left = updateCurrent(history, { scroll });
  return push(left, page(view));
}

/**
 * The search typed over a page is a stop of its own, so "back" leaves the results
 * for the page underneath. Typing more only changes that stop, and clearing the
 * field returns to the page, where it was scrolled.
 */
export function search(history: ViewHistory, query: string, scroll: number): ViewHistory {
  const here = currentEntry(history);
  if (here.query === "" && query !== "") {
    const left = updateCurrent(history, { scroll });
    return push(left, page(here.view, query));
  }
  const under = history.entries[history.index - 1];
  if (query === "" && under?.query === "" && sameView(under.view, here.view)) {
    return { entries: history.entries.slice(0, history.index), index: history.index - 1 };
  }
  if (query === here.query) return history;
  // Another search leads to other pages, so what was ahead no longer follows from it.
  return updateCurrent({ ...history, entries: history.entries.slice(0, history.index + 1) }, { query, scroll: 0 });
}

/** Opens the results for `query` as a new page, e.g. from an artist's name. */
export function openSearch(history: ViewHistory, query: string, scroll: number): ViewHistory {
  const here = currentEntry(history);
  if (here.query === query) return history;
  return push(updateCurrent(history, { scroll }), page(here.view, query));
}

/** Switches the tab of the search being shown. */
export function filterSearch(history: ViewHistory, filter: SearchFilter): ViewHistory {
  return updateCurrent(history, { filter, scroll: 0 });
}

/** Steps back (-1) or forward (1); at either end nothing happens. */
export function go(history: ViewHistory, delta: 1 | -1, scroll: number): ViewHistory {
  if (!canGo(history, delta)) return history;
  return { entries: updateCurrent(history, { scroll }).entries, index: history.index + delta };
}
