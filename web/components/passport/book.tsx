"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type ComponentProps, type CSSProperties, type PointerEvent } from "react";
import { HOUSE_OPEN } from "@/lib/house-open";
import { cameFromHouse } from "@/lib/house-visit";
import { feedHref, type Picture } from "@/lib/present";
import { leafWith, leavesOf, PER_SHEET, sheetWith, tallyOf, totalOf, type Leaf, type PadSheet, type Stamp } from "@/lib/passport";
import { useWide } from "@/lib/layout";
import { play } from "@/lib/sound";
import { openAt, usePlace, useStamps } from "@/lib/stamps";
import type { Card } from "@/lib/stories";
import { Acorn } from "../acorn";
import { Art } from "../art";
import { Icon } from "../icons";
import { InkStamp } from "./ink-stamp";
import { Land } from "./land";
import { PadRings } from "./pad-rings";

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
const SWIPE = 45; // pixels, on the open book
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
  const { continent, sheets } = leaf;
  const { at } = usePlace();
  const [open, setOpen] = useState(() => Math.max(0, sheetWith(leaf, at)));
  const sheet = Math.min(open, sheets.length - 1);
  const toSheet = (to: number) => {
    if (to === sheet || !sheets[to]) return;
    play("flip");
    setOpen(to);
    openAt(sheets[to].stamps[0]?.country ?? leaf.key); // so that it is still there on the way back from a story
  };
  return (
    <div className="book-page">
      <header>
        <h2 className="text-[28px] leading-[1.1]">{continent.name}</h2>
        <p className="mt-1 flex justify-between gap-3 text-[15px] leading-[1.35] text-[#6f5c44]">
          <span>{tallyOf(continent, leaf.all)}</span>
          {sheets.length > 1 && (
            <span role="status" aria-label={`Sheet ${sheet + 1} of ${sheets.length}`} className="flex-none font-semibold tabular-nums">
              {sheet + 1} / {sheets.length}
            </span>
          )}
        </p>
      </header>
      <Pad leaf={leaf} titles={titles} sheet={sheet} toSheet={toSheet} />
      <div className="book-view">
        <Art name={SCENES[continent.key]} className="book-scene" />
      </div>
    </div>
  );
}

const LIFT = 104; // degrees: like a page of the book, a lifted sheet is gone past its edge

/** The stamps, on a pad that is bound at its top. With more than one sheet, the land at the foot of a
 * sheet pushes it up and over, and its top edge brings the one before back down. */
function Pad({ leaf, titles, sheet, toSheet }: { leaf: Leaf; titles: Titles; sheet: number; toSheet: (to: number) => void }) {
  const { sheets, continent } = leaf;
  const pad = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; up: boolean; paper: HTMLElement | null } | null>(null);
  const dragged = useRef(false);
  const [first] = useState(sheet);
  const [used, setUsed] = useState(false);
  if (!used && sheet !== first) setUsed(true);
  const several = sheets.length > 1;
  const more = sheets[sheet + 1]?.stamps.length ?? 0;

  const down = (e: PointerEvent) => {
    dragged.current = false;
    if (several && e.isPrimary && e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, up: false, paper: null };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id || !pad.current) return;
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.paper) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      const paper = pad.current.children[dy < 0 ? sheet : sheet - 1] as HTMLElement | undefined;
      // Sideways is for the book, and there may be nothing to turn this way.
      if (Math.abs(dx) >= Math.abs(dy) || !paper?.matches(".pad-sheet") || (dy < 0 && !sheets[sheet + 1])) return void (drag.current = null);
      d.up = dy < 0;
      d.paper = paper;
      d.paper.dataset.held = "";
      dragged.current = true;
      pad.current.setPointerCapture(e.pointerId);
    }
    const part = -dy / (pad.current.offsetHeight * 0.85);
    const lean = Math.min(LIFT, Math.max(0, (d.up ? 0 : LIFT) + part * LIFT));
    d.paper.style.setProperty("--lift", `${lean}deg`);
    d.paper.style.setProperty("--dim", String(lean / LIFT));
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (!d.paper || !pad.current) return;
    e.stopPropagation();
    const part = ((e.clientY - d.y) / pad.current.offsetHeight) * (d.up ? -1 : 1);
    const quick = part > 0.05 && e.timeStamp - d.t < 250;
    void d.paper.offsetWidth; // the browser has to see where it is before it lets go
    delete d.paper.dataset.held;
    d.paper.style.removeProperty("--lift");
    d.paper.style.removeProperty("--dim");
    if (e.type === "pointerup" && (part > 0.2 || quick)) toSheet(sheet + (d.up ? 1 : -1));
  };

  return (
    <div
      ref={pad}
      className="pad"
      data-several={several || undefined}
      data-more={more > 0 || undefined}
      data-back={sheet > 0 || undefined}
      data-hint={(more > 0 && !used) || undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        dragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {sheets.map((s, i) => (
        <div key={i} className="pad-sheet" data-turned={i < sheet || undefined} inert={i !== sheet} style={{ zIndex: sheets.length - i }}>
          {/* The ones further down are drawn when they are next. */}
          {Math.abs(i - sheet) < 3 && (
            <>
              <Land of={continent.key} />
              <Stamps sheet={s} continent={continent} titles={titles} />
              {several && (
                <button
                  type="button"
                  className="pad-foot"
                  aria-label={i < sheets.length - 1 ? `Turn to ${sheets[i + 1].stamps.length} more from ${continent.name}` : `Back to the first ${PER_SHEET} from ${continent.name}`}
                  onClick={() => toSheet(i < sheets.length - 1 ? i + 1 : 0)}
                />
              )}
            </>
          )}
        </div>
      ))}
      {several && (
        <PadRings first={!sheet} onBack={() => toSheet(sheet - 1)} />
      )}
    </div>
  );
}

function Stamps({ sheet, continent, titles }: { sheet: PadSheet; continent: Leaf["continent"]; titles: Titles }) {
  return (
    <ul className="book-stamps">
      {sheet.stamps.map((s) => {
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
      {Array.from({ length: sheet.empty }, (_, i) => (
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
  );
}

/** What is in the passport, and the page it is open at. */
function usePages() {
  const saved = useStamps();
  const stamps = saved ?? NONE;
  const titles = useTitles(stamps);
  const leaves = leavesOf(stamps);
  const keys = [COVER, ...leaves.map((l) => l.key)];
  const { at, still } = usePlace();
  return { saved, titles, leaves, keys, still, at: Math.max(0, keys.indexOf(leafWith(leaves, at) ?? at)) };
}

/** The passport: a page at a time, or on a wide screen open on two. */
export function Book() {
  const wide = useWide();
  return wide ? (
    <Spread />
  ) : (
    <div className={wide === null ? "h-full wide:invisible" : "h-full"}>
      <OnePage />
    </div>
  );
}

const Arrow = ({ on, ...rest }: { on: boolean } & ComponentProps<"button">) => (
  <button type="button" aria-label={on ? "Next page" : "Page before"} className="book-turn" {...rest}>
    <span className={on ? "rotate-180" : undefined}>
      <Icon name="back" size={24} weight={2.4} />
    </span>
  </button>
);

/** Lying open, with a page on each side. Every sheet of paper has a page on its front and the next one
 * on its back, and turns over at the middle. */
function Spread() {
  const { saved, titles, leaves, keys, still, at } = usePages();
  const turned = Math.ceil(at / 2); // sheets that lie on the left
  const most = Math.floor(keys.length / 2);
  const go = (to: number) => {
    if (to < 0 || to > most || to === turned) return;
    play("page");
    openAt(keys[Math.max(0, to * 2 - 1)]);
  };
  const byKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (e.key === "ArrowRight") go(turned + 1);
    if (e.key === "ArrowLeft") go(turned - 1);
  });
  useEffect(() => {
    const press = (e: KeyboardEvent) => byKey(e);
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  const from = useRef<number | null>(null);
  const swiped = useRef(false);
  const page = (i: number) => {
    if (i >= keys.length) return <div className="book-page" />;
    return i ? <Inside leaf={leaves[i - 1]} titles={titles} /> : <Cover stamps={saved} open={() => go(1)} />;
  };
  const nameOf = (i: number) => (i ? leaves[i - 1]?.continent.name : "Cover");
  const names = [...new Set((turned ? [turned * 2 - 1, turned * 2] : [0]).map(nameOf).filter(Boolean))].join(" and ");
  return (
    <div className="spread-page">
      <Arrow on={false} disabled={!turned} onClick={() => go(turned - 1)} />
      <div
        className="spread"
        data-shut={!turned || undefined}
        data-still={still}
        onPointerDown={(e) => {
          swiped.current = false;
          from.current = e.isPrimary && e.button === 0 ? e.clientX : null;
        }}
        onPointerUp={(e) => {
          const by = from.current === null ? 0 : e.clientX - from.current;
          from.current = null;
          if (Math.abs(by) < SWIPE) return;
          swiped.current = true;
          go(turned + (by < 0 ? 1 : -1));
        }}
        onClickCapture={(e) => {
          if (!swiped.current) return;
          swiped.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {Array.from({ length: Math.ceil(keys.length / 2) }, (_, k) =>
          // The rest are out of sight, under these.
          // The first one has the front cover on it, which is wider than the paper, so it always shows.
          k && (k < turned - 2 || k > turned + 1) ? null : (
            <div key={k} className="spread-sheet" data-turned={k < turned || undefined} style={{ "--up": `${(k < turned ? k : keys.length - k) / 2 + 1}px` } as CSSProperties}>
              {k === 0 && <div className="spread-board" />}
              {[k * 2, k * 2 + 1].map((i, back) => (
                <section key={i} aria-label={nameOf(i)} inert={back ? k !== turned - 1 : k !== turned} className="spread-side">
                  {page(i)}
                </section>
              ))}
            </div>
          ),
        )}
      </div>
      <Arrow on disabled={turned === most} onClick={() => go(turned + 1)} />
      <p role="status" className="spread-name">
        {names}
      </p>
    </div>
  );
}

/** A little book: the cover, then a page or more for each continent. Every page lies in the same
 * place, and a turned one stands on its edge at the spine, so turning only ever moves what is there. */
function OnePage() {
  const { saved, titles, leaves, keys, still, at } = usePages();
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

  const router = useRouter();
  return (
    <div className="mx-auto flex h-full flex-col gap-3.5 px-[18px] tablet:max-w-[700px] tablet:py-8 pt-[max(12px,env(safe-area-inset-top))] pb-4">
      {HOUSE_OPEN && (
        <div className="flex flex-none items-center gap-3 text-head-ink">
          <Link
            href="/house"
            aria-label="Back to the tree"
            className="flex size-[46px] flex-none items-center justify-center rounded-full bg-head"
            style={{ border: "var(--chip-border)" }}
            onClick={(e) => {
              play("tick");
              if (!cameFromHouse() || e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              router.back();
            }}
          >
            <Icon name="back" weight={2.2} />
          </Link>
          <p className="text-[19px] font-semibold">Your passport</p>
        </div>
      )}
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
        <Arrow on={false} disabled={at === 0} onClick={() => go(at - 1)} />
        <p role="status" className="text-center text-[15px] font-semibold">
          {name}
        </p>
        <Arrow on disabled={at === last} onClick={() => go(at + 1)} />
      </div>
    </div>
  );
}
