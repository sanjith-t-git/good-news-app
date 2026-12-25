"use client";

// Signing in, and keeping this device and the account the same.
//
// The database decides who may read what: every request carries the reader's own short-lived key,
// and row level security answers with their rows only. Nothing secret is in this code.
// The sign-in library is fetched only by readers who sign in or already have.

import type { GoTrueClient, Session } from "@supabase/auth-js";
import { useSyncExternalStore } from "react";
import { acornDays, addAcorns, forgetFoundAcorns } from "./acorns";
import { followed, write as writeFollows } from "./follows";
import { keeps, writeKeeps, type Kept } from "./keeps";
import { isMoment, movedIn, moments, putMomentsAway, storable, takeOver, type Moment } from "./moments";
import { allMomentsSent, crossOffMoments, isGone, momentsOwner, unsentMoments, type Change } from "./moments-outbox";
import {
  crossOff, EMPTY, isEmpty, noteAcorn, noteKeep, onNote, outbox, owner, setOwner, setTreehouseOwner, treehouseOwner,
  withChanges, withKeeps, type Outbox,
} from "./outbox";
import { addSeen, forgetSeen, seenIds } from "./seen";
import type { Stamp } from "./passport";
import { settings, writeSettings, type Theme } from "./settings";
import { addStamps, forgetStamps, stamps } from "./stamps";

const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SESSION = "goody.session";
// Google sends readers straight back to this site, so its page names Goody's address and not the
// database's. The client id is public: every reader's browser shows it to Google.
const GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_PAGE ?? "https://accounts.google.com/o/oauth2/v2/auth";
const CLIENT_ID = "1052493879187-bj3fh9if9kf1o61h2pjmgq0bi93lp42l.apps.googleusercontent.com";
const ASKED = "goody.signin";
/** Where Google sends the reader back to. Google only accepts addresses on its own list. */
export const RETURN_TO = "/account/signed-in";

export type Account =
  | { state: "loading" | "out" }
  | { state: "in"; name: string | null; email: string | null; sync: "busy" | "done" | "late" };

let account: Account = { state: "loading" };
const LOADING = account;
const listeners = new Set<() => void>();
const show = (next: Account) => {
  account = next;
  listeners.forEach((fn) => fn());
};
const syncIs = (sync: "busy" | "done" | "late") => {
  if (account.state === "in" && account.sync !== sync) show({ ...account, sync });
};
export const useAccount = () =>
  useSyncExternalStore<Account>(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => account,
    () => LOADING,
  );

let made: Promise<GoTrueClient> | null = null;
function client() {
  made ??= import("@supabase/auth-js").then(({ GoTrueClient }) => {
    const c = new GoTrueClient({
      url: `${BASE}/auth/v1`,
      headers: { apikey: KEY! },
      storageKey: SESSION,
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
    });
    c.onAuthStateChange((event, session) => {
      // Not awaited here: the library waits for this function before it answers anything else.
      if (event === "SIGNED_OUT") setTimeout(left, 0);
      else if (session) setTimeout(() => arrived(session), 0);
      else if (event === "INITIAL_SESSION") show({ state: "out" });
    });
    return c;
  });
  // A failed download is tried again the next time.
  made.catch(() => (made = null));
  return made;
}

const hasSession = () => {
  try {
    return localStorage.getItem(SESSION) !== null;
  } catch {
    return false;
  }
};

let who: string | null = null;

function arrived({ user }: Session) {
  const same = who === user.id;
  who = user.id;
  if (same && account.state === "in") return;
  const meta = user.user_metadata as { full_name?: unknown; name?: unknown };
  const name = [meta.full_name, meta.name].find((n): n is string => typeof n === "string" && n !== "") ?? null;
  show({ state: "in", name, email: user.email ?? null, sync: "busy" });
  void sync();
}

/** Whether the reader said that unsent changes may be lost. */
let dropping = false;
const unsaved = () => !isEmpty(outbox()) || !allMomentsSent();

/** The lists of a reader who is gone from this device. */
function forget() {
  // One that isn't in an account stays, as without an account.
  if (treehouseOwner()) {
    writeKeeps([]);
    forgetFoundAcorns();
  }
  setOwner(null);
  writeFollows([]);
  forgetSeen();
  forgetStamps();
}

/** Signed out, here or from elsewhere: what belongs to the account leaves this device. */
function left() {
  who = null;
  putMomentsAway(dropping);
  if (owner()) forget();
  show({ state: "out" });
}

class Refused extends Error {}

/** A request in the reader's own name. With `as` it is only sent for that reader, and not for somebody
 * who signed in meanwhile. */
async function ask<T = unknown>(path: string, init: RequestInit & { prefer?: string; as?: string } = {}): Promise<T> {
  const c = await client();
  const { data } = await c.getSession();
  const { prefer, as = who, ...rest } = init;
  if (!data.session || data.session.user.id !== who || as !== who) throw new Refused("signed out");
  const res = await fetch(`${BASE}/rest/v1/${path}`, {
    signal: AbortSignal.timeout(10_000),
    ...rest,
    headers: {
      apikey: KEY!,
      authorization: `Bearer ${data.session.access_token}`,
      "content-type": "application/json",
      ...(prefer && { prefer }),
    },
  });
  if (!res.ok) throw new Refused(String(res.status));
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** The signed-in reader's id. undefined while that is still being found out, null without one. */
export const reader = () => (account.state === "loading" ? undefined : who);
/** Calls back whenever that may have changed. */
export function onAccount(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
/** Runs a database function that is open to everyone, in the reader's name if they are signed in. */
export async function callOpen<T = unknown>(name: string, body: object = {}): Promise<T> {
  const init = { method: "POST", body: JSON.stringify(body), keepalive: true };
  if (who) return ask<T>(`rpc/${name}`, init);
  if (!BASE || !KEY) throw new Refused("no database");
  const res = await fetch(`${BASE}/rest/v1/rpc/${name}`, {
    ...init,
    signal: AbortSignal.timeout(10_000),
    headers: { apikey: KEY, "content-type": "application/json" },
  });
  if (!res.ok) throw new Refused(String(res.status));
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
const call = (name: string, p_ids: number[]) =>
  ask(`rpc/${name}`, { method: "POST", body: JSON.stringify({ p_ids }), keepalive: p_ids.length < 2000 });

const callStamps = (some: Stamp[]) => {
  const own = some.filter((s) => s.story !== null);
  const p_times = own.map((s) => new Date(s.at).toISOString());
  const body = JSON.stringify({ p_ids: own.map((s) => s.story), p_times });
  return ask("rpc/merge_stamps", { method: "POST", body, keepalive: own.length < 300 });
};

const callKeeps = (some: Kept[]) => {
  const body = JSON.stringify({ p_ids: some.map((k) => k.id), p_days: some.map((k) => k.day) });
  return ask("rpc/merge_keeps", { method: "POST", body, keepalive: true });
};
const callAcorns = (p_days: string[]) => ask("rpc/merge_acorns", { method: "POST", body: JSON.stringify({ p_days }), keepalive: p_days.length < 1000 });

async function send(o: Outbox) {
  const ids = Object.keys(o.follow).map(Number);
  const on = ids.filter((id) => o.follow[id]).reverse();
  const off = ids.filter((id) => !o.follow[id]);
  if (off.length) await ask(`follows?story_id=in.(${off})`, { method: "DELETE", keepalive: true });
  if (on.length) await call("merge_follows", on);
  if (o.seen.length) await call("merge_seen", o.seen);
  if (o.stamps.length) await callStamps(o.stamps);
  if (o.settings) {
    const { sounds, theme } = settings();
    const body = JSON.stringify({ sounds, theme, settings_at: new Date().toISOString() });
    await ask(`profiles?user_id=eq.${who}`, { method: "PATCH", body, keepalive: true });
  }
  const out = Object.keys(o.keep).filter((id) => !o.keep[id]);
  const kept = withKeeps([], o.keep);
  if (out.length) await ask(`kept_stories?story_id=in.(${out})`, { method: "DELETE", keepalive: true });
  if (kept.length) await callKeeps(kept);
  if (o.acorns.length) await callAcorns(o.acorns);
  crossOff(o);
}

type Profile = { sounds: boolean; theme: Theme; settings_at: string | null };

type StampRow = { country: string; first_story_id: number | null; stamped_at: string };

async function exchange() {
  const me = who;
  if (!me) return; // signed out while waiting for another tab
  const before = owner();
  if (momentsOwner() !== me) putMomentsAway(); // someone else's, or nothing
  if (before !== me) {
    // Someone else's lists, left behind by a sign-in that ended by itself. Never mixed.
    if (before) forget();
    // The first time here: what this device already has moves into the account.
    const [mine, seen, passport] = [followed(), seenIds(), stamps()];
    if (mine.length) await call("merge_follows", mine);
    if (seen.length) await call("merge_seen", seen);
    if (passport.length) await callStamps(passport);
    if (who !== me) return;
    setOwner(me);
    const [profile] = await ask<Profile[]>("profiles?select=settings_at");
    if (!profile?.settings_at) await send({ ...EMPTY, settings: true });
  }
  const waiting = outbox();
  if (!isEmpty(waiting)) await send(waiting);
  const [follows, seen, passport, [profile]] = await Promise.all([
    ask<{ story_id: number }[]>("follows?select=story_id&order=followed_at.desc&limit=200"),
    ask<{ story_id: number }[]>("seen_stories?select=story_id&order=seen_at.desc&limit=1000"),
    ask<StampRow[]>("passport_stamps?select=country,first_story_id,stamped_at"),
    ask<Profile[]>("profiles?select=sounds,theme,settings_at"),
  ]);
  if (who !== me || owner() !== me) return;
  const now = outbox(); // what changed while we were asking
  writeFollows(withChanges(follows.map((r) => r.story_id), now.follow));
  addSeen(seen.map((r) => r.story_id).reverse());
  addStamps(passport.map((r) => ({ country: r.country, story: r.first_story_id, at: Date.parse(r.stamped_at) })));
  if (profile && !now.settings) writeSettings({ ...settings(), sounds: profile.sounds, theme: profile.theme });
  await exchangeTreehouse(me);
  await exchangeMoments(me);
}

/** Kept stories and acorns. A device can have had a signed-in reader before these could be saved, so there is
 * a note of its own on whether they have moved into the account. */
async function exchangeTreehouse(me: string) {
  const read = () =>
    Promise.all([
      ask<{ story_id: number; kept_on: string }[]>("kept_stories?select=story_id,kept_on&order=added_at.desc&limit=500", { as: me }),
      ask<{ day: string }[]>("found_acorns?select=day&limit=5000", { as: me }),
    ]);
  if (treehouseOwner() !== me) {
    const [mine, found] = [keeps(), acornDays()];
    try {
      await read();
      if (mine.length) await callKeeps(mine);
      if (found.length) await callAcorns(found);
    } catch (e) {
      // The database doesn't know about these yet. They stay on this device, as without an account.
      if (e instanceof Refused && e.message === "404") return;
      throw e;
    }
    if (who !== me) return;
    setTreehouseOwner(me);
    // What changed here while that was sent isn't written down yet.
    const now = keeps();
    for (const k of [...now].reverse()) if (!mine.some((m) => m.id === k.id)) noteKeep(k.id, k.day);
    for (const k of mine) if (!now.some((n) => n.id === k.id)) noteKeep(k.id, null);
    for (const day of acornDays()) if (!found.includes(day)) noteAcorn(day);
  }
  const [rows, days] = await read();
  if (who !== me || treehouseOwner() !== me) return;
  writeKeeps(withKeeps(rows.map((r) => ({ id: r.story_id, day: r.kept_on })), outbox().keep));
  addAcorns(days.map((d) => d.day));
}

const PAGE = 500;
type MomentRow = Omit<Moment, "at"> & { changed_at: string };

async function sendMoments(me: string, changes: Change[]) {
  // A page that is closing may only send a little.
  const small = changes.length <= 50;
  for (let i = 0; i < changes.length; i += 200) {
    const p_moments = changes.slice(i, i + 200).map((c) => {
      const at = new Date(c.at).toISOString();
      if (isGone(c)) return { id: c.id, at, removed: true };
      const { id, day, text, more, picture, look } = c;
      return { id, day, text: storable(text), more: storable(more), picture, look, at };
    });
    await ask("rpc/merge_moments", { method: "POST", body: JSON.stringify({ p_moments }), keepalive: small, as: me });
  }
}

/** The letters in the jar. They have their own notes on whose they are, because nothing may be lost or
 * shown to someone else, and because a device can have had a signed-in reader before it had this. */
async function exchangeMoments(me: string) {
  if (momentsOwner() !== me) {
    const here = moments();
    try {
      await sendMoments(me, here);
      await ask("good_moments?select=id&limit=1", { as: me });
    } catch (e) {
      // The database doesn't know about letters yet. They stay on this device, as without an account.
      if (e instanceof Refused && e.message === "404") return;
      throw e;
    }
    if (who !== me) return;
    movedIn(me, here);
  }
  const changes = Object.values(unsentMoments());
  if (changes.length) {
    await sendMoments(me, changes);
    crossOffMoments(changes);
  }
  const all: Moment[] = [];
  for (let rows: MomentRow[], last = ""; ; last = rows[PAGE - 1].id) {
    const columns = "id,day,text,more,picture,look,changed_at";
    const next = last && `&id=gt.${last}`;
    rows = await ask<MomentRow[]>(`good_moments?select=${columns}&removed=is.false&order=id&limit=${PAGE}${next}`, { as: me });
    all.push(...rows.map(({ changed_at, ...m }) => ({ ...m, at: Date.parse(changed_at) })).filter(isMoment));
    if (rows.length < PAGE) break;
  }
  if (who === me && momentsOwner() === me) takeOver(all);
}

const RETRY_MS = 30_000;
let running: Promise<void> | null = null;
let again = false;
let timer = 0;
let last = 0;

/** One exchange at a time, also between tabs. Resolves when everything is saved, or rejects. */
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
        if (!who) return;
        if (navigator.locks) await navigator.locks.request("goody.sync", exchange);
        else await exchange();
      } while (again);
      last = Date.now();
      syncIs("done");
    } catch {
      // Offline or refused: the changes stay written down and are sent later.
      syncIs("late");
      timer = window.setTimeout(() => void sync(), RETRY_MS);
    } finally {
      running = null;
    }
  })();
  return running;
}

let started = false;
/** Called once when the site opens. Readers without an account download nothing for it. */
export function startAccount() {
  if (started) return;
  started = true;
  onNote(() => {
    if (!who) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => void sync(), 1500);
  });
  const onSight = () => {
    if (!who) return;
    const waiting = unsaved();
    if (document.visibilityState === "hidden" ? waiting : waiting || Date.now() - last > 60_000) void sync();
  };
  document.addEventListener("visibilitychange", onSight);
  window.addEventListener("online", onSight);
  if (hasSession()) client().catch(() => show({ state: "out" }));
  else {
    if (owner() || momentsOwner()) left();
    show({ state: "out" });
  }
}

export type Problem = "offline" | "not-ready";

/** Leaves for Google's own page. Only comes back with an answer when that didn't work. */
export async function signIn(): Promise<Problem> {
  try {
    const res = await fetch(`${BASE}/auth/v1/settings`, { headers: { apikey: KEY! }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return "offline";
    const { external } = (await res.json()) as { external?: { google?: boolean } };
    if (!external?.google) return "not-ready";
    // state proves that the answer belongs to this request, nonce that the pass was made for it.
    const [state, nonce] = [crypto.randomUUID(), crypto.randomUUID()];
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
    const hashed = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(ASKED, JSON.stringify({ state, nonce }));
    const query = new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: location.origin + RETURN_TO,
      response_type: "id_token",
      scope: "openid email",
      prompt: "select_account",
      state,
      nonce: hashed,
    });
    const page = new URL(GOOGLE);
    page.search = query.toString();
    location.assign(page);
    return await new Promise<Problem>(() => {}); // the page is on its way out
  } catch {
    return "offline";
  }
}

/** The Android app signs in through this page too: Google only sends readers back to a website. The app marks its
 * requests, and its answer goes on to it and nowhere else. */
const FOR_APP = "app.";
const APP = process.env.NEXT_PUBLIC_APP_PACKAGE ?? "app.goodynews.reader.nativeapp";

/** Where to hand Google's answer on to the app, or null when this browser asked for it. */
export function appAddress(hash: string): string | null {
  const answer = new URLSearchParams(hash.slice(1));
  if (!answer.get("state")?.startsWith(FOR_APP)) return null;
  const query = new URLSearchParams();
  for (const key of ["state", "id_token", "error"]) if (answer.get(key)) query.set(key, answer.get(key)!);
  // The package is named, so that no other app can take the answer.
  return `intent://signed-in?${query}#Intent;scheme=goody;package=${APP};end`;
}

export type Finish = "in" | "stopped" | "failed";
let finishing: Promise<Finish> | null = null;

async function finish(): Promise<Finish> {
  // Google's answer is in the part of the address that browsers never send to a server.
  const answer = new URLSearchParams(location.hash.slice(1));
  history.replaceState(history.state, "", location.pathname);
  try {
    const asked = JSON.parse(localStorage.getItem(ASKED) ?? "{}") as { state?: string; nonce?: string };
    localStorage.removeItem(ASKED);
    if (!asked.state || answer.get("state") !== asked.state) return "failed";
    if (answer.get("error") === "access_denied") return "stopped";
    const token = answer.get("id_token");
    if (!token) return "failed";
    const { error } = await (await client()).signInWithIdToken({ provider: "google", token, nonce: asked.nonce });
    return error ? "failed" : "in";
  } catch {
    return "failed";
  }
}
/** Turns Google's answer into a sign-in. An answer works once, and only in the browser that asked. */
export const finishSignIn = () => (finishing ??= finish());

/** False when the last changes could not be saved first. `anyway` signs out without them. */
export async function signOut(anyway = false): Promise<boolean> {
  if (!anyway) {
    await sync();
    if (unsaved()) return false;
  }
  const c = await client();
  dropping = anyway;
  try {
    await c.signOut({ scope: "local" });
    left();
  } finally {
    dropping = false;
  }
  return true;
}

/** Erases the account and everything saved in it. */
export async function deleteAccount(): Promise<boolean> {
  try {
    await ask("rpc/delete_my_account", { method: "POST", body: "{}" });
  } catch {
    return false;
  }
  dropping = true;
  await (await client()).signOut({ scope: "local" }).catch(() => {});
  left();
  dropping = false;
  return true;
}
