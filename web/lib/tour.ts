"use client";

// The short welcome tour. It opens by itself once, on the first visit to Discover, and again from the
// account page for whoever asks. Someone who came for a story by a link gets to read it first.

import { useSyncExternalStore } from "react";

const KEY = "goody.tour";
let open = false;
const listeners = new Set<() => void>();
function set(to: boolean) {
  open = to;
  listeners.forEach((fn) => fn());
}

export function startTour() {
  set(true);
}
export function endTour() {
  set(false);
}
/** Whether to show it now without being asked. Says yes once. */
export function tourDue(path: string): boolean {
  if (path !== "/" && path !== "/reels") return false;
  try {
    if (localStorage.getItem(KEY)) return false;
    localStorage.setItem(KEY, "1");
    return true;
  } catch {
    return false; // it couldn't be remembered, and would come back on every page
  }
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const useTour = () => useSyncExternalStore(subscribe, () => open, () => false);
