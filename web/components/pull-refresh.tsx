"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ENOUGH, give, HOLD, squeeze } from "@/lib/pull";
import { play } from "@/lib/sound";
import { Acorn } from "./acorn";

/** Fetches what a refreshed list needs, and returns the function that shows it. */
export type Loader = () => Promise<() => void>;

let loader: Loader | null = null;
let start: (() => void) | null = null;
let held = false;

/** Says how the list on this page is refreshed. */
export function useRefresh(load: Loader) {
  const latest = useEffectEvent(load);
  useEffect(() => {
    const mine = () => latest();
    loader = mine;
    return () => {
      if (loader === mine) loader = null;
    };
  }, []);
}

/** Refreshes the open page as if it had been pulled, from wherever the reader is. False when the
 * page has nothing to refresh. */
export function refreshNow() {
  if (!start || !loader) return false;
  start();
  return true;
}

/** True while a finger is pulling, so that sideways swipes leave it alone. */
export const isPulling = () => held;

const LEAST_MS = 650; // long enough to see that something happened
const MISSED_MS = 1800;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(r));
/** Waits until new cards are drawn, so that what moves next starts smoothly. */
const drawn = async () => {
  let last = performance.now();
  for (let i = 0; i < 12; i++) {
    await frame();
    const now = performance.now();
    if (i && now - last < 25) return;
    last = now;
  }
};
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Wraps a page whose list can be pulled down to refresh it. The page scrolls by itself, or
 * something in it marked data-scroll does. */
export function PullRefresh({ children, className = "" }: { children: ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const nut = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "loading" | "missed">("idle");

  useEffect(() => {
    const el = outer.current!;
    const body = page.current!;
    const acorn = nut.current!;
    const scroller = () => el.querySelector("[data-scroll]") ?? document.scrollingElement!;
    const atTop = () => scroller().scrollTop < 1;
    let busy = false;
    let gone = false;
    let y = 0;

    // Whole pixels, or a thin light line shows where the page meets the gap.
    const draw = (at: number) => {
      const to = Math.round(at);
      y = to;
      const s = squeeze(to);
      el.toggleAttribute("data-pulled", to > 0);
      body.style.transform = to ? `translate3d(0,${to}px,0)` : "";
      acorn.style.transform = `translateY(${to / 2}px) scale(${s.x},${s.y})`;
    };

    /** Slides from where the page is now to the resting place, a little too far and back. */
    const drop = async () => {
      const from = y;
      draw(HOLD);
      if (calm()) return;
      const timing = { duration: from ? 220 : 380, easing: "cubic-bezier(0.3, 0.7, 0.3, 1)" };
      const past = from > HOLD ? [] : [{ transform: `translate3d(0,${HOLD + 16}px,0)`, offset: 0.6 }];
      const first = from ? `translate3d(0,${from}px,0)` : "translate3d(0,0,0)";
      await body.animate([{ transform: first }, ...past, { transform: `translate3d(0,${HOLD}px,0)` }], timing)
        .finished.catch(() => {});
    };

    /** Springs back to the top, squeezes against it, and settles. */
    const bounce = async () => {
      const from = y;
      if (from && !calm()) {
        const small = Math.min(1, from / HOLD);
        const pose = (move: number, tall: number) => `translate3d(0,${move}px,0) scale(1,${tall})`;
        await body
          .animate(
            [
              { transform: pose(from, 1), easing: "cubic-bezier(0.5, 0, 0.8, 0.6)" },
              { transform: pose(0, 1), offset: 0.34, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
              { transform: pose(0, 1 - 0.03 * small), offset: 0.54, easing: "ease-in-out" },
              { transform: pose(0, 1 + 0.008 * small), offset: 0.8, easing: "ease-in-out" },
              { transform: pose(0, 1) },
            ],
            { id: "bounce", duration: 300 + 320 * small },
          )
          .finished.catch(() => {});
      }
      if (!held) draw(0);
    };

    const refresh = async () => {
      const load = loader;
      if (busy || !load) return;
      busy = true;
      play("tick");
      setState("loading");
      let missed = false;
      const [show] = await Promise.all([
        load().catch(() => {
          missed = true;
          return () => {};
        }),
        drop(),
        wait(LEAST_MS),
      ]);
      // The new order goes in while the page is held down, and the bounce uncovers it.
      flushSync(show);
      if (!gone) {
        if (!missed) scroller().scrollTo({ top: 0, behavior: "instant" });
        setState(missed ? "missed" : "idle");
        if (missed) await wait(MISSED_MS);
        else await drawn();
      }
      if (!gone) await bounce();
      setState("idle");
      busy = false;
    };

    const fromAnywhere = async () => {
      if (busy) return;
      const s = scroller();
      const tall = s.clientHeight;
      if (!atTop()) {
        if (calm()) s.scrollTo({ top: 0, behavior: "instant" });
        else {
          if (s.scrollTop > tall) s.scrollTo({ top: tall, behavior: "instant" });
          s.scrollTo({ top: 0, behavior: "smooth" });
          for (const end = performance.now() + 900; !atTop() && performance.now() < end; ) await frame();
          s.scrollTo({ top: 0, behavior: "instant" });
        }
      }
      if (!gone) await refresh();
    };

    const moveTo = (to: number) => {
      const before = y;
      for (const a of body.getAnimations()) if (a.id === "bounce") a.cancel();
      draw(to);
      if (before < ENOUGH && to >= ENOUGH) navigator.vibrate?.(8);
    };
    const letGo = () => {
      held = false;
      if (y >= ENOUGH) void refresh();
      else void bounce();
    };

    // A finger. The first few pixels decide whether this is a pull, for the rest of the touch.
    let touch: { x: number; y: number } | null = null;
    // A touch that began further down and has scrolled up to the top can go on into a pull.
    let coming = false;
    const down = (e: TouchEvent) => {
      if (held) letGo(); // a second finger ends the pull
      const t = e.touches[0];
      const free = !busy && loader && e.touches.length === 1 && !(e.target as Element).closest("dialog");
      touch = free && atTop() ? { x: t.clientX, y: t.clientY } : null;
      coming = Boolean(free) && !touch;
    };
    const move = (e: TouchEvent) => {
      if (coming) {
        // Browsers that bounce by themselves go below zero here: up() looks at how far.
        if (!atTop() || scroller().scrollTop < 0) return;
        const t = e.touches[0];
        touch ??= { x: t.clientX, y: t.clientY };
        const to = t.clientY - touch.y;
        if (to < 3 && !held) return;
        held = true;
        moveTo(give(to));
        return;
      }
      if (!touch) return;
      const dx = Math.abs(e.touches[0].clientX - touch.x);
      const dy = e.touches[0].clientY - touch.y;
      if (!held && Math.hypot(dx, dy) < 3) return;
      const sideways = dx > dy && dy < 12;
      if (sideways || !e.cancelable) {
        touch = null;
        if (held) letGo();
        return;
      }
      e.preventDefault();
      held = true;
      moveTo(give(dy));
    };
    const up = () => {
      const own = coming && !held && scroller().scrollTop < -50;
      touch = null;
      coming = false;
      if (held) letGo();
      else if (own) void refresh();
    };

    // Two fingers on a trackpad. Only a push that began at the top counts, so coasting up to the
    // top never refreshes, and the rest of a push that did is ignored. A trackpad goes on sending
    // ever smaller steps after the fingers lift, so steps that grow again are a new push.
    let last = 0;
    let sum = 0;
    let fresh = false;
    let low = Infinity; // the smallest step of the push so far, while at the top
    let timer = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || e.ctrlKey) return;
      const step = Math.abs(e.deltaY);
      const again = e.timeStamp - last > 250 || step > low * 1.5 + 3;
      if (again) fresh = atTop() && !(e.target as Element).closest("dialog");
      if (!sum && !atTop()) fresh = false; // it has gone on to scroll the page
      low = !atTop() || e.deltaY > 0 ? Infinity : again ? step : Math.min(low, step);
      last = e.timeStamp;
      if (!fresh || busy || !loader || (e.deltaY > 0 && !sum)) return;
      e.preventDefault();
      sum = Math.max(0, sum - e.deltaY);
      held = true;
      moveTo(give(sum * 0.6));
      const done = () => {
        sum = 0;
        if (y >= ENOUGH) fresh = false;
        letGo();
      };
      clearTimeout(timer);
      if (y >= ENOUGH) done();
      else timer = window.setTimeout(done, 160);
    };

    const mine = () => void fromAnywhere();
    start = mine;
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", up);
    el.addEventListener("touchcancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      gone = true;
      held = false;
      if (start === mine) start = null;
      clearTimeout(timer);
      for (const a of body.getAnimations()) a.cancel();
      draw(0);
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", up);
      el.removeEventListener("touchcancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, []);

  return (
    <div ref={outer} className={`pull relative ${className}`}>
      <div className="pull-gap absolute inset-x-0 top-0 flex h-[170px] justify-center bg-head text-head-ink">
        {state === "missed" ? (
          <p className="pt-[26px] text-sm">Couldn&apos;t refresh. Check your connection.</p>
        ) : (
          <div ref={nut} className="absolute -top-[17px] origin-center">
            <div className={state === "loading" ? "hop" : undefined}>
              <Acorn size={34} />
            </div>
          </div>
        )}
      </div>
      <p role="status" className="sr-only">
        {state === "loading" ? "Getting new stories" : ""}
      </p>
      {/* On a layer of its own all the time. Given one only when a pull begins, a phone draws the
          whole page again just then, and the pull stutters. */}
      <div ref={page} className={`relative z-[1] origin-top bg-(--bg) will-change-transform ${className}`}>
        {children}
      </div>
    </div>
  );
}
