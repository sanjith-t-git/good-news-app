"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { feedHref, type Picture } from "@/lib/present";
import { leafWith, leavesOf, tallyOf, totalOf, type Leaf, type Stamp } from "@/lib/passport";
import { play } from "@/lib/sound";
import { openAt, usePlace, useStamps } from "@/lib/stamps";
import type { Card } from "@/lib/stories";
import { Acorn } from "../acorn";
import { Art } from "../art";
import { Icon } from "../icons";
import { InkStamp } from "./ink-stamp";

const SCENES: Record<string, Picture> = {
  africa: "elephants",
  asia: "lantern",
  europe: "lighthouse",
  "north-america": "mountains",
  "south-america": "forest",
  oceania: "reef",
  antarctica: "whale",
};
const COVER = "cover";
const OPEN = -104; // degrees: a turned page is seen edge-on at 90, and gone after that
const TURN = 0.16; // how much of the width a finger has to travel to turn a page
const NONE: Stamp[] = [];

type Titles = Record<number, string>;

/** The stories behind the stamps. Ones the site no longer has stay without a name. */
function useTitles(stamps: Stamp[]): Titles {
  const [titles, setTitles] = useState<Titles>({});
  const missing = stamps.flatMap((s) => (s.story !== null && !(s.story in titles) ? [s.story] : [])).slice(0, 200);
  const key = missing.join();
  useEffect(() => {
    if (!key) return;
    let live = true;
    fetch(`/api/stories?ids=${key}`, { signal: AbortSignal.timeout(10_000) })
      .then((res) => (res.ok ? (res.json() as Promise<{ cards: Card[] }>) : Promise.reject(new Error(String(res.status)))))
      .then(({ cards }) => {
        if (!live) return;
        const found = new Map(cards.map((c) => [c.id, c.title]));
        setTitles((had) => ({ ...had, ...Object.fromEntries(key.split(",").map((id) => [id, found.get(Number(id)) ?? ""])) }));
      })
      .catch(() => {}); // offline: the stamps are there without their stories
    return () => {
      live = false;
    };
  }, [key]);
  return titles;
}

function Cover({ stamps, open }: { stamps: Stamp[] | null; open: () => void }) {
  return (
    <div className="book-cover">
      <p className="text-[22px] font-semibold">Goody</p>
      <span className="book-seal">
        <Acorn size={116} />
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-[1.05]">Passport</h1>
        <p className="min-h-[46px] text-base leading-[1.45] text-balance text-[#f3f5ee]">
          {stamps && (stamps.length ? totalOf(stamps) : "Read a story from anywhere to get your first stamp")}
        </p>
      </div>
      <button type="button" onClick={open} aria-label="Open your passport" className="absolute inset-0 rounded-[inherit]" />
    </div>
  );
}

function Inside({ leaf, titles }: { leaf: Leaf; titles: Titles }) {
  const { continent } = leaf;
  return (
    <div className="book-page">
      <header>
        <h2 className="text-[28px] leading-[1.1]">{continent.name}</h2>
        <p className="mt-1 text-[15px] leading-[1.35] text-[#6f5c44]">{tallyOf(continent, leaf.all)}</p>
      </header>
      <ul className="book-stamps">
        {leaf.stamps.map((s) => {
          const title = s.story !== null && titles[s.story];
          const inside = (
            <>
              <InkStamp stamp={s} className="book-stamp" />
              <span className="line-clamp-2 min-h-[35px] text-[13px] leading-[1.35] text-balance [overflow-wrap:anywhere]">{title}</span>
            </>
          );
          return (
            <li key={s.country}>
              {title ? (
                <Link href={`/story/${s.story}`} draggable={false} className="book-cell">
                  {inside}
                </Link>
              ) : (
                <span className="book-cell">{inside}</span>
              )}
            </li>
          );
        })}
        {Array.from({ length: leaf.empty }, (_, i) => (
          <li key={`empty-${i}`} aria-hidden={i > 0 || undefined}>
            <span className="book-cell">
              {i === 0 ? (
                <Link href={feedHref({ places: continent.places.split(",") })} draggable={false} className="book-stamp book-slot underline underline-offset-[3px]">
                  Find a story from {continent.name}
                </Link>
              ) : (
                <span className="book-stamp book-slot" />
              )}
            </span>
          </li>
        ))}
      </ul>
      <Art name={SCENES[continent.key]} className="book-scene" />
    </div>
  );
}

/** A little book: the cover, then a page or more for each continent. Every page lies in the same
 * place, and a turned one stands on its edge at the spine, so turning only ever moves what is there. */
export function Book() {
  const saved = useStamps();
  const stamps = saved ?? NONE;
  const titles = useTitles(stamps);
  const leaves = leavesOf(stamps);
  const keys = [COVER, ...leaves.map((l) => l.key)];
  const place = usePlace();
  const { still } = place;
  const at = Math.max(0, keys.indexOf(leafWith(leaves, place.at) ?? place.at));
  const last = keys.length - 1;
  const name = at ? leaves[at - 1].continent.name : "Cover";

  const go = (to: number) => {
    const next = Math.min(last, Math.max(0, to));
    if (next !== at) play("page");
    openAt(keys[next]);
  };

  // The page follows the finger, and falls to the nearer side when it lets go.
  const book = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; going: boolean; page: HTMLElement | null; t: number } | null>(null);
  const dragged = useRef(false);
  const pageAt = (i: number) => book.current?.querySelector<HTMLElement>(`[data-leaf="${i}"]`) ?? null;
  const down = (e: PointerEvent) => {
    dragged.current = false;
    if (e.isPrimary && e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, going: false, page: null, t: e.timeStamp };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.going) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) return void (drag.current = null);
      d.going = dragged.current = true;
      book.current?.setPointerCapture(e.pointerId);
      const turning = dx < 0 ? at : at - 1;
      d.page = turning >= 0 && turning < last ? pageAt(turning) : null;
      if (d.page) d.page.dataset.held = dx < 0 ? "on" : "back";
    }
    if (!d.page || !book.current) return;
    const part = dx / book.current.offsetWidth;
    const from = d.page.dataset.held === "on" ? 0 : OPEN;
    d.page.style.transform = `rotateY(${Math.min(0, Math.max(OPEN, from - part * OPEN))}deg)`;
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    const { page } = d;
    if (!page || !book.current) return;
    const forward = page.dataset.held === "on";
    const part = ((e.clientX - d.x) / book.current.offsetWidth) * (forward ? -1 : 1);
    const quick = part > 0.04 && e.timeStamp - d.t < 250;
    const turned = e.type === "pointerup" && (part > TURN || quick);
    page.dataset.still = "false";
    void page.offsetWidth; // the browser has to see where it is before it lets go
    delete page.dataset.held;
    page.style.transform = "";
    go(turned ? at + (forward ? 1 : -1) : at);
  };

  return (
    <div className="flex h-full flex-col gap-3.5 px-[22px] pt-[max(20px,env(safe-area-inset-top))] pb-4">
      <div
        ref={book}
        className="book"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={(e) => {
          if (!dragged.current) return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {keys.map((key, i) =>
          // The rest are out of sight: under the open page, or turned.
          Math.abs(i - at) > 2 ? null : (
            <section
              key={key}
              data-leaf={i}
              data-side={i < at ? "turned" : undefined}
              data-still={still}
              aria-label={i ? leaves[i - 1].continent.name : "Cover"}
              inert={i !== at}
              className="book-leaf"
              style={{ zIndex: keys.length - i }}
            >
              {i ? <Inside leaf={leaves[i - 1]} titles={titles} /> : <Cover stamps={saved} open={() => go(1)} />}
            </section>
          ),
        )}
      </div>
      <div className="flex flex-none items-center justify-between">
        <button type="button" aria-label="Page before" disabled={at === 0} onClick={() => go(at - 1)} className="book-turn">
          <Icon name="back" size={24} weight={2.4} />
        </button>
        <p role="status" className="text-center text-[15px] font-semibold">
          {name}
          {at > 0 && leaves[at - 1].all.length > leaves[at - 1].stamps.length && (
            <span className="block text-[13px] font-medium text-muted">
              page {Number(keys[at].split("-").at(-1)) + 1} of {leaves.filter((l) => l.continent === leaves[at - 1].continent).length}
            </span>
          )}
        </p>
        <button type="button" aria-label="Next page" disabled={at === last} onClick={() => go(at + 1)} className="book-turn">
          <span className="rotate-180">
            <Icon name="back" size={24} weight={2.4} />
          </span>
        </button>
      </div>
    </div>
  );
}
