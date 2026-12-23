"use client";

// Notifications for followed stories. This device tells the database which stories it wants to hear
// about, and the pipeline sends the messages (pipeline/jobs/notify.py). It works without an account.
// The list is saved as a whole whenever it changes, and once a day in between.

import { useEffect, useSyncExternalStore } from "react";
import { callOpen, onAccount, reader } from "./account";
import { followed, onFollows } from "./follows";
import { now as installed } from "./install";

const KEY = "goody.push";
const MOST = 200;

/** hidden: the site has nothing to send with yet. install: an iPhone allows this only once Goody is
 * on the home screen. blocked: the reader said no to the browser, and only they can undo that. */
export type PushState = "loading" | "hidden" | "unsupported" | "install" | "blocked" | "off" | "on";
export type Prefs = {
  on: boolean;
  /** Quiet from this hour to that one. The same hour twice means never quiet. */
  quiet: [number, number];
  most: number;
  muted: number[];
  /** Whether Goody has already asked by itself. */
  asked: boolean;
  /** What the database was last told, so that it isn't told twice. */
  saved: string;
};
const USUAL: Prefs = { on: false, quiet: [22, 8], most: 3, muted: [], asked: false, saved: "" };

const hour = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 24;
export function readPrefs(text: string | null): Prefs {
  try {
    const v = JSON.parse(text ?? "{}") as Partial<Prefs>;
    return {
      on: v.on === true,
      quiet: Array.isArray(v.quiet) && v.quiet.length === 2 && v.quiet.every(hour) ? v.quiet : USUAL.quiet,
      most: Number.isInteger(v.most) && v.most! >= 1 && v.most! <= 10 ? v.most! : USUAL.most,
      muted: Array.isArray(v.muted) ? v.muted.filter((n) => Number.isSafeInteger(n)) : [],
      asked: v.asked === true,
      saved: typeof v.saved === "string" ? v.saved : "",
    };
  } catch {
    return USUAL;
  }
}

let raw: string | null = null;
let prefs = USUAL;
let publicKey: string | null | undefined; // undefined until asked, null when there is none
let offering = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());

function current(): Prefs {
  try {
    const now = localStorage.getItem(KEY);
    if (now !== raw) [raw, prefs] = [now, readPrefs(now)];
  } catch {
    // Storage is blocked: kept until the page closes.
  }
  return prefs;
}
function change(some: Partial<Prefs>) {
  prefs = { ...current(), ...some };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
    raw = localStorage.getItem(KEY);
  } catch {
    // The same.
  }
  tell();
}

function state(): PushState {
  if (publicKey === undefined) return "loading";
  if (publicKey === null) return "hidden";
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
    return installed() === "ios" ? "install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  return current().on && Notification.permission === "granted" ? "on" : "off";
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  document.addEventListener("visibilitychange", fn); // back from the phone's settings
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
    document.removeEventListener("visibilitychange", fn);
  };
}

let looking: Promise<void> | null = null;
/** Finds out once whether the site can send notifications, and with which key. */
function lookUp(): Promise<void> {
  looking ??= callOpen<string | null>("push_key").then(
    (key) => {
      publicKey = key || null;
      tell();
      // Allowed or blocked in the browser's own menus while the page is open.
      navigator.permissions?.query({ name: "notifications" }).then((p) => p.addEventListener("change", tell), () => {});
    },
    () => {
      looking = null; // offline, or a database without notifications: asked again the next time
      publicKey ??= null;
      tell();
    },
  );
  return looking;
}

/** Whether notifications are on, or why not. Without `ask` it only says what is known already, so that
 * pages where nobody wants notifications send no request for them. */
export function usePush(ask = true): PushState {
  useEffect(() => {
    if (ask) void lookUp();
  }, [ask]);
  return useSyncExternalStore<PushState>(subscribe, state, () => "loading");
}
export const usePrefs = () => useSyncExternalStore<Prefs>(subscribe, current, () => USUAL);
/** Known without asking the database: for the bell on a story. */
export const usePushOn = () =>
  useSyncExternalStore(subscribe, () => current().on && "Notification" in window && Notification.permission === "granted", () => false);

const bytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const same = (a: ArrayBuffer | null | undefined, b: Uint8Array) =>
  !!a && a.byteLength === b.length && new Uint8Array(a).every((v, i) => v === b[i]);

/** This browser's own address for messages, made anew when it is gone or belongs to an old key. */
async function address(key: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  const wanted = bytes(key);
  const had = await pushManager.getSubscription();
  if (had && same(had.options.applicationServerKey, wanted)) return had;
  if (had) await had.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
}

function secrets(sub: PushSubscription) {
  const { endpoint, keys } = sub.toJSON();
  const plain = (v = "") => v.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return { p_endpoint: endpoint!, p_p256dh: plain(keys?.p256dh), p_auth: plain(keys?.auth) };
}

/** The stories to be told about: the followed ones without those the reader has muted. */
export const wantedStories = (follows: number[], muted: number[]) =>
  follows.filter((id) => !muted.includes(id)).slice(0, MOST);

async function save() {
  await lookUp();
  if (!publicKey) throw new Error("not ready");
  const { quiet, most, muted, saved } = current();
  const body = {
    ...secrets(await address(publicKey)),
    p_story_ids: wantedStories(followed(), muted),
    p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    p_quiet_start: quiet[0],
    p_quiet_end: quiet[1],
    p_max_per_day: most,
  };
  const next = JSON.stringify([body, reader() ?? null, new Date().toISOString().slice(0, 10)]);
  if (next === saved) return;
  await callOpen("save_push_device", body);
  change({ saved: next });
}

let running: Promise<void> | null = null;
let again = false;
let timer = 0;
const RETRY_MS = 30_000;
const PATIENCE_MS = 20_000; // a push service that can't be reached may never answer

/** One save at a time. A change made meanwhile is saved right after. */
function sync(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  clearTimeout(timer);
  running = (async () => {
    try {
      do {
        again = false;
        // Until it is known who is reading, the stories could end up under the wrong name.
        if (!current().on || Notification.permission !== "granted" || reader() === undefined) return;
        await save();
      } while (again);
    } catch {
      timer = window.setTimeout(() => void sync(), RETRY_MS);
    } finally {
      running = null;
    }
  })();
  return running;
}
const soon = () => {
  if (!current().on) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => void sync(), 1000);
};

let started = false;
/** Called once when the site opens. Does nothing for readers without notifications. */
export function startPush() {
  if (started || !("Notification" in window)) return;
  started = true;
  onFollows(soon);
  onAccount(soon);
  window.addEventListener("online", soon);
  document.addEventListener("visibilitychange", () => {
    if (current().on) void sync(); // on the way out too, so a last follow isn't forgotten
  });
  soon();
}

/** Asks the browser and signs this device up. Has to be called from a tap. */
export async function turnOn(): Promise<"on" | "no" | "failed"> {
  change({ asked: true });
  // Nothing may be waited for before this: the browser only listens right after a tap.
  const answer = await Notification.requestPermission();
  tell();
  if (answer !== "granted") return "no";
  try {
    const late = new Promise((_, stop) => setTimeout(() => stop(new Error("too slow")), PATIENCE_MS));
    await Promise.race([save(), late]);
    change({ on: true });
    return "on";
  } catch {
    return "failed";
  }
}

/** Off on this device. The database forgets it, and the browser throws its address away. */
export async function turnOff() {
  change({ on: false, saved: "" });
  try {
    await running;
    const registration = await navigator.serviceWorker.getRegistration();
    const sub = await registration?.pushManager.getSubscription();
    if (!sub) return;
    const { p_endpoint, p_auth } = secrets(sub);
    // Even if we can't be reached: once the address is gone, the pipeline finds out and cleans up.
    await callOpen("remove_push_device", { p_endpoint, p_auth }).catch(() => {});
    await sub.unsubscribe();
  } catch {
    // Nothing left to undo.
  }
}

export function setPrefs(some: Partial<Pick<Prefs, "quiet" | "most">>) {
  change(some);
  soon();
}

export function toggleMuted(id: number) {
  const { muted } = current();
  change({ muted: muted.includes(id) ? muted.filter((n) => n !== id) : [...muted, id].slice(-MOST) });
  soon();
}

/** After a follow: asks once whether to send notifications, if that is possible here at all. */
export function offerPush() {
  if (current().asked || current().on || offering) return;
  void lookUp().then(() => {
    if (!["off", "install"].includes(state()) || current().asked) return;
    offering = true;
    tell();
  });
}
export function closeOffer() {
  offering = false;
  change({ asked: true });
}
export const usePushOffer = () => useSyncExternalStore(subscribe, () => offering, () => false);
