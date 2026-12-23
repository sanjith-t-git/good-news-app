"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ACORN_TEST, forgetAcorns, lookForAcorn } from "@/lib/acorns";
import { MOVES } from "@/lib/living";
import { lightShadows } from "@/lib/living-parts";
import { pictureWords } from "@/lib/picture-words";
import type { Picture } from "@/lib/present";
import { play } from "@/lib/sound";
import { Acorn } from "./acorn";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const files = new Map<string, Promise<string>>();
let made = 0;

/** The drawing itself, so its parts can move. The file is our own. */
async function draw(src: string): Promise<SVGSVGElement> {
  const text = files.get(src) ?? fetch(src).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));
  files.set(src, text);
  text.catch(() => files.delete(src));
  const page = new DOMParser().parseFromString(await text, "image/svg+xml");
  const svg = document.importNode(page.documentElement, true) as unknown as SVGSVGElement;
  svg.id = `living-${++made}`;
  lightShadows(svg);
  return svg;
}

// A mouse on its way to somewhere else shouldn't start every picture it crosses.
const HOVER_MS = 40;
// The page has slid in by then, or the panel has come up. Making a drawing in the middle of that would
// hold it up.
const SETTLED_MS = { silent: 450, aloud: 280 };

/** Makes the picture in `box` live for as long as it is on screen. Returns what a tap does. With
 * `greet` it also plays once by itself, silently or with its sound. */
function useLiving(box: RefObject<HTMLSpanElement | null>, src: string, name: Picture, greet: "silent" | "aloud") {
  const drawing = useRef<SVGSVGElement | null>(null);
  const running = useRef<Animation[]>([]);
  const start = useRef(() => {});
  useEffect(() => {
    const place = box.current;
    const moves = MOVES[name];
    if (!place || !moves || calm()) return;
    const panel = place.closest("dialog");
    let left = false;
    let hush = () => {};
    let quiet: Animation[] | null = null;
    let begun = false;
    const perform = (aloud: boolean) => {
      if (!drawing.current || running.current.some((a) => a.playState === "running")) return;
      running.current = moves.tap(drawing.current);
      if (aloud) hush = play(moves.sound);
    };
    start.current = () => perform(true);
    // As a panel closes, everything in it is over at once.
    const end = () => {
      left = true;
      hush();
      drawing.current?.getAnimations({ subtree: true }).forEach((a) => a.pause());
    };
    panel?.addEventListener("leaving", end);
    const watcher = new IntersectionObserver(
      async ([{ isIntersecting }]) => {
        if (!isIntersecting) return quiet?.forEach((a) => a.pause());
        if (quiet) return quiet.forEach((a) => a.play());
        if (begun) return;
        begun = true;
        const [svg] = await Promise.all([draw(src).catch(() => null), new Promise((r) => setTimeout(r, SETTLED_MS[greet]))]);
        if (!svg || left) return void (begun = false);
        place.replaceChildren(svg);
        drawing.current = svg;
        quiet = moves.quiet(svg);
        perform(greet === "aloud");
      },
      { threshold: 0.35 },
    );
    watcher.observe(place);
    return () => {
      end();
      panel?.removeEventListener("leaving", end);
      watcher.disconnect();
      drawing.current?.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      place.replaceChildren();
      drawing.current = null;
      running.current = [];
      start.current = () => {};
    };
  }, [box, src, name, greet]);
  return () => start.current();
}

/** A picture on a card. It is still, and plays once, silently, when a mouse comes over the card. It
 * stops the moment the mouse leaves, and its drawing goes too, so a long list stays light. */
export function HoverArt({ name, className, eager }: { name: Picture; className: string; eager?: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const place = box.current;
    const card = place?.closest("article");
    const moves = MOVES[name];
    if (!place || !card || !moves) return;
    let visit = 0; // counts the mouse coming and going, so a drawing that arrives too late isn't shown
    let timer = 0;
    let moving: Animation[] = [];
    const clear = () => {
      moving.forEach((a) => a.cancel());
      moving = [];
      place.replaceChildren();
    };
    const enter = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || calm()) return;
      const mine = ++visit;
      timer = window.setTimeout(async () => {
        const svg = await draw(`/art/${name}.svg`).catch(() => null);
        if (!svg || mine !== visit) return;
        place.replaceChildren(svg);
        moving = [...moves.quiet(svg), ...moves.tap(svg)];
      }, HOVER_MS);
    };
    const leave = () => {
      visit++;
      clearTimeout(timer);
      clear();
    };
    card.addEventListener("pointerenter", enter);
    card.addEventListener("pointerleave", leave);
    return () => {
      leave();
      card.removeEventListener("pointerenter", enter);
      card.removeEventListener("pointerleave", leave);
    };
  }, [name]);
  return (
    <span className={`art ${className}`}>
      <span ref={box} aria-hidden="true" className="living-moves" />
      {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing */}
      <img src={`/art/${name}.svg`} alt={pictureWords(name)} width={360} height={220} loading={eager ? "eager" : "lazy"} />
    </span>
  );
}

/** A story's picture. It plays once when it is opened. With `story`, a tap plays it again, and now and then an acorn falls out. */
export function LivingArt({ name, className, story }: { name: Picture; className: string; story?: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const tap = useLiving(box, `/art/${name}.svg`, name, "silent");
  const [acorns, setAcorns] = useState(0);
  const sure = useRef<number | undefined>(undefined); // only in a test build: the next tap finds one
  const tapped = () => {
    tap();
    if (acorns) return setAcorns(0);
    const now = lookForAcorn(story!, sure.current);
    sure.current = undefined;
    if (!now) return;
    setAcorns(now);
    play("acorn");
  };
  return (
    <span className={`art ${className}`}>
      <span ref={box} aria-hidden="true" className="living-moves" />
      {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing */}
      <img src={`/art/${name}.svg`} alt={pictureWords(name)} width={360} height={220} />
      {story !== undefined && (
        <>
          <button
            type="button"
            aria-label="Play the picture"
            className="living-tap"
            onClick={tapped}
          />
          {ACORN_TEST && !acorns && (
            <button
              type="button"
              className="absolute right-4 bottom-4 z-[2] rounded-full bg-[#28190c]/70 px-3 py-2 text-[13px] text-[#fffaf0]"
              onClick={() => {
                forgetAcorns();
                sure.current = 0;
                tapped();
              }}
            >
              Preview: drop an acorn
            </button>
          )}
          <span role="status">
            {acorns > 0 && (
              <span className="found-acorn">
                <span>
                  <Acorn size={30} />
                </span>
                <span>{acorns === 1 ? "You found a hidden acorn!" : `You found a hidden acorn! That's ${acorns} now.`}</span>
              </span>
            )}
          </span>
        </>
      )}
    </span>
  );
}

/** A thing from the treehouse, up close. It plays once as it opens, and again with each tap. */
export function LivingThing({ name, src, width, height, framed }: { name: Picture; src: string; width: number; height: number; framed: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const tap = useLiving(box, src, name, "aloud");
  return (
    <span className={`living-thing ${framed ? "is-framed" : ""}`}>
      <span ref={box} aria-hidden="true" className="living-moves" />
      {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing */}
      <img src={src} alt={pictureWords(name)} width={width} height={height} />
      <button type="button" aria-label="Play the picture" className="living-tap" onClick={tap} />
    </span>
  );
}
