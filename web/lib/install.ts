"use client";

// Putting Goody on the phone's home screen. Chrome and others hand over their own question, which
// may only be asked after a tap. iPhones have none, so there we can only show the steps.

import { useSyncExternalStore } from "react";

type Offer = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window {
    goodyInstall?: Offer; // set by the script in the page layout
  }
}

/** installed: opened from the home screen, or just added. ask: the browser has a question ready.
 * ios and menu: the reader has to do it, through Safari's Share button or the browser's menu. */
export type Install = "installed" | "ask" | "ios" | "menu";
let added = false;

const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function now(): Install {
  if (added || matchMedia("(display-mode: standalone)").matches || "standalone" in navigator && navigator.standalone) {
    return "installed";
  }
  return window.goodyInstall ? "ask" : isIos() ? "ios" : "menu";
}

function subscribe(fn: () => void) {
  const done = () => {
    added = true;
    window.goodyInstall = undefined;
    fn();
  };
  window.addEventListener("beforeinstallprompt", fn);
  window.addEventListener("appinstalled", done);
  return () => {
    window.removeEventListener("beforeinstallprompt", fn);
    window.removeEventListener("appinstalled", done);
  };
}
export const useInstall = () => useSyncExternalStore<Install | null>(subscribe, now, () => null);

/** Shows the browser's own question. A question can be used once, then the browser sends another. */
export async function askInstall(): Promise<boolean> {
  const offer = window.goodyInstall;
  if (!offer) return false;
  window.goodyInstall = undefined;
  await offer.prompt();
  return (await offer.userChoice).outcome === "accepted";
}

const VISITS = "goody.visits";
const ANSWER = "goody.install";
const INVITES = 2;

/** Counts this visit once, and says whether it is one of the first that may bring up the question. */
export function mayInvite(): boolean {
  try {
    if (!sessionStorage.getItem(VISITS)) {
      sessionStorage.setItem(VISITS, "1");
      localStorage.setItem(VISITS, String(Number(localStorage.getItem(VISITS) ?? 0) + 1));
    }
    return Number(localStorage.getItem(VISITS)) <= INVITES && !localStorage.getItem(ANSWER);
  } catch {
    return false;
  }
}

export function answered(answer: "yes" | "no") {
  try {
    localStorage.setItem(ANSWER, answer);
  } catch {
    // Storage is blocked: visits aren't counted then either, so there is no invitation.
  }
}
