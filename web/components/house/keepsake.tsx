"use client";

import Link from "next/link";
import { useCallback, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { dayName, type Thing } from "@/lib/house";
import { isLiving } from "@/lib/living";
import { placeName } from "@/lib/present";
import { play } from "@/lib/sound";
import { LivingThing } from "../living";
import { closeSheet, openLight, Sheet } from "../sheet";
import { pictureOf, ThingPicture } from "./thing";

/** Takes a thing off its shelf, from where it stands on the screen. */
export type PickUp = (thing: Thing, from: DOMRect) => void;

const FLY_MS = 240;
const SNAPPY = "cubic-bezier(0.2, 0.85, 0.3, 1)"; // away at once, and soft at the end

const LINES: Record<Thing["kind"], { name: string; line: (day: string) => string }> = {
  souvenir: { name: "Souvenir", line: (day) => `You followed this story until it was finished on ${day}.` },
  keepsake: { name: "Keepsake", line: (day) => `You kept this story on ${day}.` },
  parcel: {
    name: "Still going",
    line: (day) => `You've followed this story since ${day}. It unwraps when the story is finished.`,
  },
};

function Plaque({ thing, close, onRemove }: { thing: Thing; close: () => void; onRemove?: () => void }) {
  const { name, flag } = placeName(thing.country);
  const [sure, setSure] = useState(false);
  return (
    <div className="flex flex-col gap-4 px-1 pt-1">
      <div className="plaque-picture">
        {thing.kind !== "parcel" && isLiving(thing.picture) ? (
          <LivingThing name={thing.picture} {...pictureOf(thing)} />
        ) : (
          <ThingPicture thing={thing} />
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-[20px] leading-[1.25] [overflow-wrap:anywhere]">{thing.title}</h3>
        <p className="text-[14px] text-muted">
          {flag && <span aria-hidden="true">{flag} </span>}
          {name}
        </p>
        <p role={sure ? "alert" : undefined} className="text-[15px] leading-[1.45]">
          {sure ? "Remove this story from your treehouse?" : LINES[thing.kind].line(dayName(thing.day))}
        </p>
      </div>
      {/* The way to keep it stands where the way to remove it was, so tapping twice changes nothing. */}
      <div className="flex flex-col gap-2.5">
        {sure ? (
          <button type="button" onClick={onRemove} className="btn btn-sun min-h-[50px]">
            Yes, remove it
          </button>
        ) : (
          <Link href={`/story/${thing.story}`} onClick={close} className="btn btn-sun min-h-[50px]">
            Read the story
          </Link>
        )}
        {onRemove && (
          <button
            type="button"
            onClick={() => {
              play("tick");
              setSure(!sure);
            }}
            className="btn btn-ghost min-h-[50px]"
          >
            {sure ? "Keep it" : "Remove from treehouse"}
          </button>
        )}
      </div>
    </div>
  );
}

/** A copy of the picture flies from the shelf to its place in the panel. A copy, because the panel
 * would cut the picture itself off on the way. It has its full size from the start and begins scaled
 * down, so the browser draws it once and then only moves it. */
function fly(picture: HTMLElement, from: DOMRect) {
  const to = picture.getBoundingClientRect();
  if (!to.width || !from.width) return () => {};
  const copy = picture.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("button, .living-moves").forEach((e) => e.remove());
  copy.setAttribute("aria-hidden", "true");
  copy.classList.add("flying");
  Object.assign(copy.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` });
  document.body.append(copy);
  picture.style.visibility = "hidden";
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  const flight = copy.animate([{ transform: `translate(${x}px, ${y}px) scale(${from.height / to.height})` }, { transform: "none" }], {
    duration: FLY_MS,
    easing: SNAPPY,
  });
  const land = () => {
    flight.onfinish = null;
    flight.cancel();
    copy.remove();
    picture.style.visibility = "";
  };
  flight.onfinish = land;
  return land;
}

/** The panel with one thing up close. It keeps to itself what is open, so that opening it doesn't make
 * React go through the whole treehouse. */
export function Keepsake({ ref, onRemove }: { ref: Ref<PickUp>; onRemove?: (thing: Thing) => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  // `turn` lets the same thing, picked again, start afresh.
  const [picked, setPicked] = useState<{ thing: Thing; from: DOMRect; turn: number } | null>(null);
  const turns = useRef(0);
  const pick = useCallback<PickUp>((thing, from) => setPicked({ thing, from, turn: ++turns.current }), []);
  useImperativeHandle(ref, () => pick, [pick]);
  const opened = useRef(0);

  useLayoutEffect(() => {
    const panel = sheet.current;
    // The page is kept while a story is read, and this runs again on the way back. Only a tap opens the panel.
    if (!picked || !panel || opened.current === picked.turn) return;
    opened.current = picked.turn;
    openLight(panel);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const picture = panel.querySelector<HTMLElement>(".plaque-picture > *");
    const land = picture ? fly(picture, picked.from) : () => {};
    panel.animate([{ opacity: 0, transform: "translateY(28px) scale(0.97)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: SNAPPY });
    panel.addEventListener("leaving", land);
    return () => {
      panel.removeEventListener("leaving", land);
      land();
    };
  }, [picked]);

  return (
    <Sheet
      light
      sheet={sheet}
      id="plaque"
      title={picked ? LINES[picked.thing.kind].name : ""}
      onClosed={() => {
        if (!sheet.current?.open) setPicked(null); // unless another thing was tapped meanwhile
      }}
    >
      {picked && (
        <Plaque
          key={picked.turn}
          thing={picked.thing}
          close={() => closeSheet(sheet.current)}
          onRemove={
            onRemove &&
            (() => {
              closeSheet(sheet.current);
              onRemove(picked.thing);
            })
          }
        />
      )}
    </Sheet>
  );
}
