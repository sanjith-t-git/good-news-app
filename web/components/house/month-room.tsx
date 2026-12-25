"use client";

import { useEffect, useRef } from "react";
import { monthIndex, shelfName, type Room, type Thing } from "@/lib/house";
import { WALLS } from "./paper";
import { SeasonWindow } from "./season-window";
import { watchSway } from "./sway";
import { ThingPicture } from "./thing";

/** A month's room: four shelves on the wall, one for each week. A full shelf slides sideways. */
export function MonthRoom({ room, onPick }: { room: Room; onPick: (thing: Thing, from: DOMRect) => void }) {
  const month = monthIndex(room.key);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => watchSway(box.current!), []);
  return (
    <div ref={box} className="room" style={{ "--wall": WALLS[month] } as React.CSSProperties}>
      <div className="relative h-[13%] flex-none">
        <svg viewBox="0 0 120 120" aria-hidden="true" className="lamp absolute -top-16 left-0 h-[calc(100%+64px)] w-auto overflow-visible">
          <circle cx={60} cy={96} r={58} fill="#ffe9a8" opacity={0.25} />
          <path d="M60 0v84" stroke="#3b2b21" strokeWidth={3} />
          <path d="M34 106q4-28 26-28t26 28z" fill="#f2be3a" />
        </svg>
        <div className="absolute top-1 right-9 bottom-0">
          <SeasonWindow month={month} />
        </div>
      </div>
      {room.weeks.map((things, week) => {
        const name = shelfName(room.key, week);
        return (
          <section key={week} aria-label={name} className="mx-4 flex min-h-0 flex-1 flex-col">
            <div className="shelf">
              {things.map((thing) => (
                <button
                  key={thing.story}
                  type="button"
                  aria-label={thing.title}
                  data-story={thing.story}
                  onClick={(e) => onPick(thing, e.currentTarget.firstElementChild!.getBoundingClientRect())}
                  // A finger held down does the same as a tap. Android has no click for it, only this.
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onPick(thing, e.currentTarget.firstElementChild!.getBoundingClientRect());
                  }}
                  className="thing"
                >
                  <ThingPicture thing={thing} />
                </button>
              ))}
              {!things.length && (
                <p className="m-auto rounded-lg bg-[#28190c]/60 px-2.5 py-1 text-[13px] text-[#fffaf0]">A quiet week</p>
              )}
            </div>
            <div className="plank">
              <h2 className="plank-tag">{name}</h2>
            </div>
          </section>
        );
      })}
      <div aria-hidden="true" className="floor" />
    </div>
  );
}
