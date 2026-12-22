"use client";

import { useEffect, useRef, useState } from "react";
import { used } from "@/lib/count";
import { HOUSE_OPEN } from "@/lib/house-open";
import { play, type Sound } from "@/lib/sound";
import { endTour } from "@/lib/tour";
import { Acorn } from "../acorn";
import { EnvelopePatterns } from "../jar/envelope";
import { FollowScene, HouseScene, JarScene, LAYERS, PassportScene } from "./scenes";

type Stop = { key: string; title: string; line: string; /** What is heard, and when, in milliseconds. */ sounds: [Sound, number][] };
const ALL: Stop[] = [
  {
    key: "follow",
    title: "Good news you can follow",
    line: "Tap Follow on a story, and see what happens next until it's finished.",
    sounds: [["follow", 1150]],
  },
  {
    key: "house",
    title: "Your treehouse fills up",
    line: "Every story you follow to its end leaves a souvenir here.",
    sounds: [["closer", 1300], ["lidDown", 2800]],
  },
  {
    key: "jar",
    title: "A jar for good moments",
    line: "Write down something good that happened to you, and open it again one day.",
    sounds: [["letterNew", 700]],
  },
  {
    key: "passport",
    title: "A passport to stamp",
    line: "Read a story from a new country, and you get its stamp.",
    sounds: [["stamp", 800], ["flip", 2950]],
  },
];
const STOPS = ALL.filter((s) => HOUSE_OPEN || (s.key !== "house" && s.key !== "jar"));
const SWIPE = 45; // pixels
const LEAVE_MS = 320;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A walk through one forest, past what there is in Goody. */
export function Tour() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const [now] = useState(() => new Date());
  const from = useRef<number | null>(null);
  const last = at === STOPS.length - 1;

  useEffect(() => {
    const el = dialog.current;
    if (!el || el.open) return;
    el.showModal();
    el.focus(); // the panel itself, so that no button starts out marked
  }, []);
  useEffect(() => {
    const timers = STOPS[at].sounds.map(([sound, after]) => setTimeout(() => play(sound), after));
    return () => timers.forEach(clearTimeout);
  }, [at]);

  const leave = (whole: boolean) => {
    const el = dialog.current;
    if (!el?.open || el.dataset.leaving) return;
    used(whole ? "tour" : "tour_skipped");
    if (calm()) return endTour();
    el.dataset.leaving = "";
    setTimeout(endTour, LEAVE_MS);
  };
  const go = (to: number) => {
    if (to < 0 || to === at) return;
    if (to >= STOPS.length) return leave(true);
    play("tick");
    setAt(to);
  };

  const scene = (key: string) =>
    key === "follow" ? (
      <FollowScene />
    ) : key === "house" ? (
      <HouseScene month={`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`} />
    ) : key === "jar" ? (
      <JarScene />
    ) : (
      <PassportScene now={now.getTime()} />
    );

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label="Welcome to Goody"
      className="tour"
      onCancel={(e) => {
        e.preventDefault();
        leave(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" && !last) go(at + 1);
        if (e.key === "ArrowLeft") go(at - 1);
      }}
      onPointerDown={(e) => {
        from.current = e.isPrimary ? e.clientX : null;
      }}
      onPointerUp={(e) => {
        const moved = from.current === null ? 0 : e.clientX - from.current;
        from.current = null;
        // Only the button ends the tour, not a swipe too many.
        if (Math.abs(moved) > SWIPE && !(moved < 0 && last)) go(at + (moved < 0 ? 1 : -1));
      }}
      onPointerCancel={() => {
        from.current = null;
      }}
    >
      <EnvelopePatterns />
      <div aria-hidden="true" className="tour-scene">
        <div className="house" data-look="afternoon">
          <span className="tour-sky" />
          <span className="tour-sky tour-dusk" style={{ opacity: at / (STOPS.length - 1) }} />
          {LAYERS.map(({ share, picture }) => (
            <svg
              key={share}
              viewBox="0 0 1560 600"
              preserveAspectRatio="xMinYMax slice"
              className="tour-layer"
              style={{ transform: `translateX(${-at * 25 * share}%)` }}
            >
              {picture}
            </svg>
          ))}
          <div className="tour-walk" style={{ transform: `translateX(${-at * 100}cqw)` }}>
            {STOPS.map((s, i) => (
              <div key={s.key} className="tour-stop" data-on={i === at ? "" : undefined} style={{ left: `calc(${i * 100}cqw + 50cqw - 195 * var(--u))` }}>
                {scene(s.key)}
              </div>
            ))}
          </div>
        </div>
        <span className="absolute top-[max(16px,env(safe-area-inset-top))] left-4 flex items-center gap-[9px] text-[#13241b]">
          <span className="flex size-9 items-center justify-center rounded-[10px] bg-[#f2be3a]">
            <Acorn size={26} />
          </span>
          <span className="text-[22px] font-bold tracking-[-0.01em]">Goody</span>
        </span>
      </div>
      <div className="tour-words">
        <div className="grid" aria-live="polite">
          {STOPS.map((s, i) => (
            <div key={s.key} className="tour-text" data-side={i === at ? undefined : i < at ? "past" : "ahead"} aria-hidden={i !== at}>
              <h2 className="text-[26px] leading-[1.15]">{s.title}</h2>
              <p className="text-base leading-[1.45] text-muted">{s.line}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => leave(false)} className="btn -ml-3 px-3! text-muted" style={{ visibility: last ? "hidden" : undefined }}>
            Skip
          </button>
          <span role="img" aria-label={`Step ${at + 1} of ${STOPS.length}`} className="flex flex-1 justify-center gap-[7px]">
            {STOPS.map((s, i) => (
              <span key={s.key} className="tour-dot" data-on={i === at ? "" : undefined} />
            ))}
          </span>
          <button type="button" onClick={() => go(at + 1)} className="btn btn-sun min-h-[50px] min-w-[104px] text-base">
            {last ? "Start" : "Next"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
