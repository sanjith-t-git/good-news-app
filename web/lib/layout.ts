"use client";

// How much room there is. A phone has one column. A tablet standing up gets more columns and keeps the
// menu at the bottom. Anything wider has the menu at the side, and room to show a story beside the list.
// app/globals.css has the same limits.

import { useSyncExternalStore } from "react";

export const WIDE = "(min-width: 1000px) and (min-height: 500px)";
export const DESK = "(min-width: 1200px) and (min-height: 500px)";
const KEY = "goody.view";

/** Discover on a wide screen: cards in columns, or a list with the open story beside it. */
export type Look = "grid" | "list";
const isLook = (v: unknown): v is Look => v === "grid" || v === "list";

let picked: Look | null = null;
const listeners = new Set<() => void>();

function choice(): Look | null {
  try {
    const v = localStorage.getItem(KEY);
    return isLook(v) ? v : null;
  } catch {
    return picked; // storage is blocked: kept until the page closes
  }
}

const isWide = () => matchMedia(WIDE).matches;
/** Until the reader chooses, a tablet lying down starts with the list and a laptop with the grid. */
export const lookNow = (): Look => (isWide() && (choice() ?? (matchMedia(DESK).matches ? "grid" : "list")) === "list" ? "list" : "grid");

/** The styles go by this. The script in the page layout sets it before anything is drawn. */
function show() {
  if (lookNow() === "list") document.documentElement.dataset.view = "list";
  else delete document.documentElement.dataset.view;
}

export function chooseLook(look: Look) {
  picked = look;
  try {
    localStorage.setItem(KEY, look);
  } catch {
    // Storage is blocked.
  }
  show();
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  const changed = () => {
    show();
    fn();
  };
  const sizes = [matchMedia(WIDE), matchMedia(DESK)];
  listeners.add(fn);
  window.addEventListener("storage", changed);
  for (const s of sizes) s.addEventListener("change", changed);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", changed);
    for (const s of sizes) s.removeEventListener("change", changed);
  };
}

/** Both are null until the browser has been asked. */
export const useLook = () => useSyncExternalStore<Look | null>(subscribe, lookNow, () => null);
export const useWide = () => useSyncExternalStore<boolean | null>(subscribe, isWide, () => null);
