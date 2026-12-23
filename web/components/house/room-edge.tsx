"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { makeWay } from "./make-way";

// The edge of a month's room on a wide screen. Pulling it gives the shelves more space, and the tree
// beside it makes way. app/globals.css keeps the width between the same limits.

const KEY = "goody.room";
const USUAL = 390;
const LEAST = 360;
const MOST = 0.64; // of the page
const STEP = 60; // for the arrow keys
const SLIP = 4; // how far a pointer may slip and still be a click

function saved() {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v >= LEAST ? v : USUAL;
  } catch {
    return USUAL;
  }
}

export function RoomEdge({ hidden }: { hidden: boolean }) {
  const edge = useRef<HTMLDivElement>(null);
  const house = () => edge.current!.closest<HTMLElement>(".house")!;
  const [width, setWidth] = useState(saved);
  const [most, setMost] = useState(1000);
  const drag = useRef<{ x: number; width: number; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = edge.current!.parentElement!;
    const measure = () => setMost(Math.max(LEAST, Math.round(el.clientWidth * MOST)));
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    return () => resized.disconnect();
  }, []);
  useLayoutEffect(() => {
    edge.current!.parentElement!.style.setProperty("--room", `${width}px`);
  }, [width]);

  const now = Math.min(width, most);
  // The tree stays in the middle of what the room leaves free.
  const settled = useRef(!hidden); // a room that was open from the start has nothing to slide
  useLayoutEffect(() => {
    const tree = house().querySelector<HTMLElement>(".place-tree");
    if (tree) makeWay(tree, now / -2, !settled.current && !drag.current);
  }, [now]);
  useLayoutEffect(() => {
    const tree = house().querySelector<HTMLElement>(".place-tree");
    const seen = requestAnimationFrame(() => (settled.current = false));
    return () => {
      cancelAnimationFrame(seen);
      if (tree?.isConnected) makeWay(tree, 0, true);
    };
  }, []);
  const within = (w: number) => Math.round(Math.min(most, Math.max(LEAST, w)));
  const keep = (w: number) => {
    const next = within(w);
    setWidth(next);
    try {
      localStorage.setItem(KEY, String(next));
    } catch {
      // Storage is blocked: it lasts until the page closes.
    }
  };
  const turn = () => keep(now > (LEAST + most) / 2 ? USUAL : most);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, width: now, moved: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || (!d.moved && Math.abs(e.clientX - d.x) < SLIP)) return;
    d.moved = true;
    house().setAttribute("data-pulling", "");
    setWidth(within(d.width + d.x - e.clientX));
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    house().removeAttribute("data-pulling");
    if (d.moved) keep(now);
    else if (e.type === "pointerup") turn();
  };
  const press = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") keep(now + STEP);
    else if (e.key === "ArrowRight") keep(now - STEP);
    else if (e.key === "Enter" || e.key === " ") turn();
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={edge}
      role="separator"
      aria-orientation="vertical"
      aria-label="Width of the room"
      aria-valuenow={now}
      aria-valuemin={LEAST}
      aria-valuemax={most}
      tabIndex={0}
      title="Pull to make the room wider"
      className="room-edge"
      data-hidden={hidden || undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={press}
    >
      <span aria-hidden="true" />
    </div>
  );
}
