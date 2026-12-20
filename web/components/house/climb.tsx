import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import type { Room, TimeOfDay } from "@/lib/house";
import { play } from "@/lib/sound";
import { Tree } from "./tree";
import { makeZoom, watchPinch, type Zoom } from "./zoom";

// Where the reader was, for when they come out of a room.
let spot: number | null = null;
let lastRoom: string | null = null;

export const leftRoom = (key: string) => {
  lastRoom = key;
};
export const forgetSpot = () => {
  spot = lastRoom = null;
};

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The tree from its two distances: the whole of it, and close up, where it scrolls. */
export function Climb(p: {
  rooms: Room[];
  look: TimeOfDay;
  closer: boolean;
  onZoom: (closer: boolean) => void;
  onEnter: (key: string, from: Element) => void;
}) {
  const { rooms, look, closer } = p;
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const zoom = useRef<Zoom | null>(null);

  const settle = useEffectEvent((to: boolean) => {
    if (zoom.current?.closer !== to) play(to ? "closer" : "away");
    zoom.current?.go(to ? 1 : 0, calm());
    p.onZoom(to);
  });
  const start = useEffectEvent(() => {
    const el = scroller.current!;
    zoom.current = makeZoom(box.current!, closer);
    if (!closer) return;
    el.scrollTop = spot ?? el.scrollHeight;
    const house = lastRoom && el.querySelector(`[data-room="${lastRoom}"]`);
    if (!house) return;
    const [a, b] = [house.getBoundingClientRect(), el.getBoundingClientRect()];
    const size = b.height / el.clientHeight; // the view may still be moving, and bigger than it will be
    if (a.top < b.top || a.bottom > b.bottom) el.scrollTop += (a.top + a.bottom - b.top - b.bottom) / 2 / size;
  });

  useLayoutEffect(() => {
    start();
    const stop = watchPinch(box.current!, zoom.current!, (to) => settle(to));
    return () => {
      stop();
      zoom.current?.hold();
    };
  }, []);
  // The button changes the address first, and the view follows. After a quick pinch in and out, an
  // older address can still arrive here late, so it only counts while it is the current one.
  useEffect(() => {
    if (new URLSearchParams(location.search).has("in") === closer) zoom.current?.go(closer ? 1 : 0, calm());
  }, [closer]);

  return (
    <div ref={box} data-sound className="climb">
      <button
        type="button"
        inert={closer}
        className="absolute inset-0 block size-full"
        onClick={(e) => {
          const { top, height } = e.currentTarget.getBoundingClientRect();
          zoom.current?.aim(e.detail ? e.clientY - top : height / 2);
          play("tick");
          zoom.current?.go(1, calm());
          p.onZoom(true);
        }}
      >
        <span className="sr-only">Look closer at your rooms</span>
        <Tree rooms={rooms} look={look} />
      </button>
      <div
        ref={scroller}
        inert={!closer}
        data-scroller
        onScroll={(e) => {
          spot = e.currentTarget.scrollTop;
        }}
        className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-width:none]"
      >
        <Tree rooms={rooms} look={look} onEnter={p.onEnter} />
      </div>
    </div>
  );
}
