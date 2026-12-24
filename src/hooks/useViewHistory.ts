import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { canGo, currentEntry, filterSearch, go, openSearch, search, startHistory, visit } from "../lib/viewHistory";
import type { View } from "../types";
import type { SearchFilter } from "./useCatalog";

/** How long a page that is still loading gets to grow back to its old height. */
const RESTORE_MS = 3000;

/**
 * Scrolls to `target`. Search results and collections arrive later, so it keeps
 * trying while the page grows, until it gets there or the user scrolls. Returns
 * how to give up; `onDone` runs once either way.
 */
function restoreScroll(element: HTMLElement, target: number, onDone: () => void): () => void {
  element.scrollTop = target;
  const arrived = () => element.scrollTop >= target - 1;
  if (arrived()) {
    onDone();
    return () => {};
  }
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
    element.removeEventListener("wheel", stop);
    element.removeEventListener("pointerdown", stop);
    window.removeEventListener("keydown", onKey);
    onDone();
  };
  const onKey = (event: KeyboardEvent) => {
    if (/^(Page|Home|End|Tab)/.test(event.key)) stop();
  };
  const observer = new MutationObserver(() => {
    element.scrollTop = target;
    if (arrived()) stop();
  });
  observer.observe(element, { childList: true, subtree: true });
  const timer = window.setTimeout(stop, RESTORE_MS);
  element.addEventListener("wheel", stop, { passive: true });
  element.addEventListener("pointerdown", stop);
  window.addEventListener("keydown", onKey);
  return stop;
}

/**
 * The workspace's back and forward. `scroller` goes on the scrolling element: it is
 * the same one for every page, so its position is saved and put back by hand.
 */
export function useViewHistory(initial: View) {
  const [history, setHistory] = useState(() => startHistory(initial));
  const entry = currentEntry(history);

  const element = useRef<HTMLElement | null>(null);
  // Where the page is headed while it is still being restored.
  const pending = useRef<number | null>(null);
  // Where it was when the workspace went away (mini mode).
  const parked = useRef(0);
  const scrolled = () => pending.current ?? element.current?.scrollTop ?? 0;

  const scroller = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    element.current = node;
    node.scrollTop = parked.current;
    return () => {
      parked.current = node.scrollTop;
      element.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (!element.current) return;
    pending.current = entry.scroll;
    return restoreScroll(element.current, entry.scroll, () => {
      pending.current = null;
    });
    // `entry` changes identity exactly when the shown page does.
  }, [entry]);

  const change = useCallback((next: (past: typeof history, from: number) => typeof history) => {
    const from = scrolled();
    setHistory((past) => next(past, from));
  }, []);

  return {
    ...entry,
    scroller,
    open: useCallback((view: View) => change((past, from) => visit(past, view, from)), [change]),
    back: useCallback(() => change((past, from) => go(past, -1, from)), [change]),
    forward: useCallback(() => change((past, from) => go(past, 1, from)), [change]),
    /** What is typed in the search field. */
    setQuery: useCallback((query: string) => change((past, from) => search(past, query, from)), [change]),
    searchFor: useCallback((query: string) => change((past, from) => openSearch(past, query, from)), [change]),
    setFilter: useCallback((filter: SearchFilter) => change((past) => filterSearch(past, filter)), [change]),
    canGoBack: canGo(history, -1),
    canGoForward: canGo(history, 1),
  };
}
