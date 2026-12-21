import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import type { Room, TimeOfDay } from "@/lib/house";
import { play } from "@/lib/sound";
import { Tree } from "./tree";
import { makeZoom, watchPinch, type Zoom } from "./zoom";

// Where the reader was, for when they come back from a story.
let spot: number | null = null;
export const forgetSpot = () => {
  spot = null;
};

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The tree from its two distances: the whole of it, and close up, where it scrolls. It stays where it
 * is while the reader is in a room, which lies on top. */
export function Climb(p: {
  rooms: Room[];
  look: TimeOfDay;
  closer: boolean;
  /** The month whose room lies on top of the tree. */
  room: string | null;
  onZoom: (closer: boolean) => void;
  onEnter: (key: string, from: Element) => void;
}) {
  const { rooms, look, closer, room } = p;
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
    if (closer) el.scrollTop = spot ?? el.scrollHeight;
  });

  useLayoutEffect(() => {
    start();
    const stop = watchPinch(box.current!, zoom.current!, (to) => settle(to));
    return () => {
      stop();
      zoom.current?.hold();
    };
  }, []);

  // Behind the room, the tree moves along to that month's house, so that coming out ends there. A
  // house that was tapped is in view already, and the tree must not move while it can still be seen.
  const covered = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const before = covered.current;
    covered.current = room;
    const el = scroller.current!;
    const house = room && room !== before && before !== null && el.querySelector(`[data-room="${room}"]`);
    if (!house) return;
    const [a, b] = [house.getBoundingClientRect(), el.getBoundingClientRect()];
    if (a.top < b.top || a.bottom > b.bottom) el.scrollTop += (a.top + a.bottom - b.top - b.bottom) / 2;
  }, [room]);

  // The button changes the address first, and the view follows. After a quick pinch in and out, an
  // older address can still arrive here late, so it only counts while it is the current one.
  useEffect(() => {
    if (new URLSearchParams(location.search).has("in") === closer) zoom.current?.go(closer ? 1 : 0, calm());
  }, [closer]);

  return (
    <div ref={box} data-sound className="climb">
      <div inert={closer} className="absolute inset-0">
        {/* Behind the houses. The drawing lets every tap beside them through to it. */}
        <button
          type="button"
          aria-label="Look closer at your rooms"
          className="absolute inset-0 block size-full"
          onClick={(e) => {
            const { top, height } = e.currentTarget.getBoundingClientRect();
            zoom.current?.aim(e.detail ? e.clientY - top : height / 2);
            play("tick");
            zoom.current?.go(1, calm());
            p.onZoom(true);
          }}
        />
        <Tree rooms={rooms} look={look} onEnter={p.onEnter} />
      </div>
      <div
        ref={scroller}
        inert={!closer}
        data-scroller
        onScroll={(e) => {
          spot = e.currentTarget.scrollTop;
        }}
        className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-width:none]"
      >
        <Tree rooms={rooms} look={look} near onEnter={p.onEnter} />
      </div>
    </div>
  );
}
