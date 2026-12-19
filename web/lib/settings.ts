"use client";

import { useSyncExternalStore } from "react";
import { note } from "./outbox";

export type Theme = "system" | "light" | "dark";
/** `personal` stays on this device, like what it is based on. */
export type Settings = { sounds: boolean; theme: Theme; personal: boolean };

const KEY = "goody.settings"; // the script in the page layout reads this too
const USUAL: Settings = { sounds: true, theme: "system", personal: true };
let raw: string | null = null;
let current = USUAL;
const listeners = new Set<() => void>();

const isTheme = (v: unknown): v is Theme => v === "system" || v === "light" || v === "dark";

export function settings(): Settings {
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return current; // storage is blocked: kept until the page closes
  }
  if (now !== raw) {
    raw = now;
    try {
      const v = JSON.parse(now ?? "{}") as Partial<Settings>;
      current = {
        sounds: v.sounds !== false,
        theme: isTheme(v.theme) ? v.theme : "system",
        personal: v.personal !== false,
      };
    } catch {
      current = USUAL;
    }
  }
  return current;
}

/** Puts the chosen colors on the page. */
export function showTheme() {
  const { theme } = settings();
  const dark = theme === "system" ? matchMedia("(prefers-color-scheme: dark)").matches : theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  // The phone's own bar around the page takes its color from here.
  for (const el of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const own = el.media.includes("dark") ? "#0c120e" : "#13241b";
    el.content = theme === "system" ? own : dark ? "#0c120e" : "#13241b";
  }
}

/** Takes over settings from the account, without sending them back there. */
export function writeSettings(next: Settings) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    raw = localStorage.getItem(KEY);
  } catch {
    // Storage is blocked: kept until the page closes.
  }
  showTheme();
  listeners.forEach((fn) => fn());
}

export function changeSettings(some: Partial<Settings>) {
  writeSettings({ ...settings(), ...some });
  note("settings");
}

function subscribe(fn: () => void) {
  const other = () => {
    showTheme();
    fn();
  };
  listeners.add(fn);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", other);
  };
}

/** null until the browser has been asked. */
export const useSettings = () => useSyncExternalStore<Settings | null>(subscribe, settings, () => null);
