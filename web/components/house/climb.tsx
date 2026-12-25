import { useCallback, useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import type { Room, TimeOfDay } from "@/lib/house";
import { openAhead, play } from "@/lib/sound";
import { Tree } from "./tree";
import { makeZoom, watchPinch, type Zoom } from "./zoom";

// Where the reader was, for when they come back from a story.
let spot: number | null = null;
export const forgetSpot = () => {
  spot = null;
};

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Climber = {
  /** To the whole tree, also from the middle of a zoom that the address knows nothing of yet. */
  away: () => void;
};
type Enter = (key: string, from: Element) => void;

/** Always the same function for the trees, which would otherwise be drawn up again with every change. */
function useEnter(now: Enter) {
  const enter = useRef(now);
  useLayoutEffect(() => {
    enter.current = now;
  });
  return useCallback<Enter>((key, from) => enter.current(key, from), []);
}

/** Behind a room, the tree moves along to that month's house, so that coming out ends there. A house
 * that was tapped is in view already, and the tree must not move while it can still be seen. */
function useAlong(room: string | null) {
  const scroller = useRef<HTMLDivElement>(null);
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
  return scroller;
}

const SCROLLS = "absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain [scrollbar-width:none]";

/** The tree on a phone: one view that starts at the foot of the tree and scrolls up. There is no zoom.
 * Two drawings of this size, and changing between them, were more than a phone could draw in time. */
export function Trunk(p: { rooms: Room[]; grows: boolean; look: TimeOfDay; room: string | null; onEnter: Enter }) {
  const scroller = useAlong(p.room);
  const onEnter = useEnter(p.onEnter);
  useLayoutEffect(() => {
    const el = scroller.current!;
    el.scrollTo(0, spot ?? el.scrollHeight);
  }, [scroller]);
  return (
    <div data-sound className="climb">
      <div
        ref={scroller}
        data-scroller
        onScroll={(e) => {
          spot = e.currentTarget.scrollTop;
        }}
        className={SCROLLS}
      >
        <Tree rooms={p.rooms} grows={p.grows} look={p.look} near onEnter={onEnter} />
      </div>
    </div>
  );
}

/** The tree on a wide screen, from its two distances: the whole of it, and close up, where it scrolls. It stays where it
 * is while the reader is in a room, which lies on top. */
export function Climb({ ref, ...p }: {
  rooms: Room[];
  /** This year's tree, which gets more rooms. */
  grows: boolean;
  look: TimeOfDay;
  closer: boolean;
  /** The month whose room lies on top of the tree. */
  room: string | null;
  /** The view sets off, and has got there. */
  onLeave: (closer: boolean) => void;
  onZoom: (closer: boolean) => void;
  ref: Ref<Climber>;
  onEnter: Enter;
}) {
  const { rooms, grows, look, closer, room } = p;
  const box = useRef<HTMLDivElement>(null);
  const scroller = useAlong(room);
  const zoom = useRef<Zoom | null>(null);
  const told = useRef<boolean | null>(null); // the view that was just reported from here
  // Which drawing can be used. Changing it goes through all of both, so it waits until the view rests.
  const [inside, setInside] = useState(closer);

  const onEnter = useEnter(p.onEnter);

  const settle = useEffectEvent((to: boolean, push?: number) => {
    if (zoom.current?.closer === to) return;
    play(to ? "closer" : "away");
    zoom.current?.go(to ? 1 : 0, { calm: calm(), push });
  });
  const arrive = useEffectEvent((to: boolean) => {
    setInside(to);
    told.current = to === closer ? null : to;
    p.onZoom(to);
  });
  const leave = useEffectEvent((to: boolean) => p.onLeave(to));
  const start = useEffectEvent(() => {
    const el = scroller.current!;
    zoom.current = makeZoom(box.current!, closer, { left: (to) => leave(to), arrived: (to) => arrive(to) });
    if (closer) el.scrollTo(0, spot ?? el.scrollHeight);
  });

  useImperativeHandle(ref, () => ({ away: () => zoom.current?.go(0, { calm: calm() }) }), []);

  // The first zoom has a sound, and opening the sound output in the middle of it would hold it up.
  useEffect(openAhead, []);

  useLayoutEffect(() => {
    start();
    const stop = watchPinch(box.current!, zoom.current!, (to, push) => settle(to, push));
    return () => {
      stop();
      zoom.current?.stop();
    };
  }, []);

  // The button changes the address first, and the view follows. After a quick pinch in and out, an
  // older address can still arrive here late, so it only counts while it is the current one.
  useEffect(() => {
    const own = told.current === closer;
    told.current = null;
    if (own) return;
    if (/tree|-\d\d$/.test(new URLSearchParams(location.search).get("in") ?? "") === closer) zoom.current?.go(closer ? 1 : 0, { calm: calm() });
  }, [closer]);

  return (
    <div ref={box} data-sound className="climb">
      <div inert={inside} className="absolute inset-0">
        <Tree rooms={rooms} grows={grows} look={look} onEnter={onEnter} />
      </div>
      <div
        ref={scroller}
        inert={!inside}
        data-scroller
        onScroll={(e) => {
          spot = e.currentTarget.scrollTop;
        }}
        className={SCROLLS}
      >
        <Tree rooms={rooms} grows={grows} look={look} near onEnter={onEnter} />
      </div>
    </div>
  );
}
