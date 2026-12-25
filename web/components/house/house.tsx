"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useAcorns } from "@/lib/acorns";
import { monthName, roomsOf, tally, timeOfDay, treesOf, yearOf, type Thing, type TimeOfDay } from "@/lib/house";
import { useWide } from "@/lib/layout";
import { play } from "@/lib/sound";
import { markListSeen } from "@/lib/visit";
import { Acorn } from "../acorn";
import { Icon } from "../icons";
import { Climb, type Climber, forgetSpot, Trunk } from "./climb";
import { JarPicture } from "./jar-picture";
import { Keepsake, type PickUp } from "./keepsake";
import { LOOKS } from "./looks";
import { MonthRoom } from "./month-room";
import { PassportPicture } from "./passport-picture";
import { RoomEdge } from "./room-edge";
import { SideLink } from "./side-link";
import { pictureOf } from "./thing";

// Where the reader is, kept in the address: "" is in front of the whole tree, "tree" is close up, and
// 2027-06 is that month's room. The tree of an earlier year is at 2026, and close up at 2026-tree. So the phone's own back button walks out of the house, and coming
// back from a story ends in the same room.
const TREE = "tree";
const addressOf = (at: string) => (at ? `/house?in=${at}` : "/house");

/** How a room comes or goes: it opens over the tree, closes again, or slides in beside another one. */
type Way = "in" | "out" | "next" | "before";
type Step = { to: string; way: Way; origin: string };

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The middle of something on screen, as a spot in the house to zoom in on. */
function middleOf(el: Element, house: Element) {
  const a = el.getBoundingClientRect();
  const b = house.getBoundingClientRect();
  const x = ((a.left + a.width / 2 - b.left) / b.width) * 100;
  const y = ((a.top + a.height / 2 - b.top) / b.height) * 100;
  return `${x.toFixed(1)}% ${y.toFixed(1)}%`;
}

// The reader's clock. It is looked at again each minute, and when Goody comes back on screen.
const clock = {
  watch(changed: () => void) {
    const timer = setInterval(changed, 60_000);
    document.addEventListener("visibilitychange", changed);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", changed);
    };
  },
  now: () => timeOfDay(new Date().getHours()),
};

const ROUND = "house-round";
const DOOR_MS = 150;

const GO_MS = 260;

/** `hint` takes the place of the count in a room, and `failed` is said in front of the tree too. Rooms go back to
 * `since` even when nothing is left in them. Without `onRemove` nothing can be taken out. */
export function House({ things, today, since, hint, failed, onRemove }: {
  things: Thing[];
  today: string;
  since?: string;
  hint?: string;
  failed?: string;
  onRemove?: (story: number) => void;
}) {
  const trees = useMemo(() => treesOf(roomsOf(things, today, since)), [things, today, since]);
  const params = useSearchParams();
  // The address reaches the page through the router, which takes a moment. A move doesn't wait for it.
  const [ahead, setAhead] = useState<string | null>(null);
  const known = params.get("in") ?? "";
  if (ahead === known) setAhead(null);
  const asked = ahead ?? known;
  useEffect(() => {
    // The phone's back button wins over a move that is still on its way.
    const back = () => setAhead((to) => (to === (new URLSearchParams(location.search).get("in") ?? "") ? to : null));
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const years = [...trees.keys()];
  const latest = years.at(-1)!;
  const year = years.find((y) => y === yearOf(asked)) ?? latest;
  const rooms = trees.get(year)!;
  const whole = year === latest ? "" : year;
  const near = year === latest ? TREE : `${year}-${TREE}`;
  const room = rooms.some((r) => r.key === asked) ? asked : null;
  // On a wide screen a room opens at the side, and the tree beside it can still be used. Only there does
  // the tree have a second, closer view.
  const wide = useWide() ?? false;
  const at = room ?? (wide && asked === near ? near : whole);
  // Which of the two views of the tree is behind the room, and is there again on the way out.
  const [closer, setCloser] = useState(at !== whole);
  if (!room && closer !== (at === near)) setCloser(at === near);

  const acorns = useAcorns();
  const [step, setStep] = useState<Step | null>(null);
  // The tree is always there, and rooms open on top of it. Nothing big has to be drawn while something
  // moves, which is what made phones flicker. A room being left stays until it has gone.
  const [shown, setShown] = useState<{ room: string | null; leaving: string | null; moving: boolean }>({
    room,
    leaving: null,
    moving: false,
  });
  if (shown.room !== room) {
    const moving = step?.to === at;
    setShown({ room, leaving: moving ? shown.room : null, moving });
  }
  const still = { room, leaving: null, moving: false };

  // /house?look=night shows another time of the day, to check the drawing.
  const [chosen] = useState(() => (Object.keys(LOOKS) as TimeOfDay[]).find((name) => name === params.get("look")));
  const now = useSyncExternalStore(clock.watch, clock.now, () => null);
  const look = chosen ?? now;

  const house = useRef<HTMLDivElement>(null);
  const keepsake = useRef<PickUp>(null);
  const opening = useRef(false); // a door is swinging, so a second tap has nothing to add
  // The spot each place was entered at, to step back out of the same one.
  const [entered, setEntered] = useState<Record<string, string>>({});

  // Coming back from another page starts afresh.
  useEffect(
    () => () => {
      if (!new URLSearchParams(location.search).has("in")) forgetSpot();
    },
    [],
  );

  // The rooms are one tap away, so what is in them is fetched before that tap.
  useEffect(() => {
    for (const t of things) if (t.kind !== "parcel") new Image().src = pictureOf(t).src;
  }, [things]);

  const move = (to: string, way: Way, from = "50% 60%") => {
    // A tap during a move ends that move and starts the next one.
    if (shown.moving) setShown(still);
    const spot = way === "in" ? from : entered[at];
    if (way !== "out") setEntered({ ...entered, [to]: spot ?? from });
    setAhead(to);
    setStep(calm() ? null : { to, way, origin: spot ?? from });
    if (way === "in") history.pushState(null, "", addressOf(to));
    // Going out is the same as the phone's back button, unless the visit began inside.
    else if (way === "out" && spot) history.back();
    else history.replaceState(null, "", addressOf(to));
  };

  // The two views of the tree share one step of the phone's history. With a step for each, pinching
  // a few times left a pile of them, and the back button had to be tapped once for every one.
  // The button moves with the camera. The page itself only hears of it once that stands still.
  const bar = useRef<HTMLDivElement>(null);
  const climber = useRef<Climber>(null);
  const leaveFor = (closer: boolean) => bar.current?.toggleAttribute("data-far", !closer);
  const zoomTo = (closer: boolean) => {
    const address = addressOf(closer ? near : whole);
    if (location.pathname + location.search !== address) history.replaceState(null, "", address);
  };

  const visit = (to: string) => {
    play("tick");
    forgetSpot(); // another tree starts at its foot
    const there = to === latest ? "" : to;
    setStep(null);
    setAhead(there);
    history.pushState(null, "", addressOf(there));
  };

  // The door swings open first, and the room comes out of it. Only the door moves, never the tree.
  const enter = async (to: string, el: Element) => {
    if (!house.current || (room && !wide) || room === to || opening.current) return;
    play("tick");
    const door = el.querySelector("[data-door]");
    const spot = middleOf(door ?? el, house.current);
    if (door && !calm()) {
      opening.current = true;
      // A tap on the menu meanwhile wins. Its page is still on the way, so the address can't tell.
      let left = false;
      const tapped = (e: Event) => {
        left ||= !house.current?.contains(e.target as Node);
      };
      document.addEventListener("click", tapped, true);
      const swing = door.animate([{ transform: "none" }, { transform: "scaleX(0.12)" }], {
        duration: DOOR_MS,
        easing: "ease-out",
        fill: "forwards",
      });
      await swing.finished.catch(() => {});
      document.removeEventListener("click", tapped, true);
      opening.current = false;
      setTimeout(() => swing.cancel(), 800); // shut again, once the room lies over it
      if (left || location.pathname !== "/house") return;
    }
    if (room) move(to, to < room ? "before" : "next");
    else move(to, "in", spot);
  };

  // It shrinks away on its shelf, and the things after it move up.
  const remove = async ({ story }: Thing) => {
    const el = house.current?.querySelector<HTMLElement>(`.thing[data-story="${story}"]`);
    if (el && !calm()) {
      const { width } = el.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(el.parentElement!).columnGap) || 0;
      const go = el.animate(
        [
          { width: `${width}px`, marginRight: "0px", opacity: 1, transform: "none" },
          { width: `${width}px`, marginRight: "0px", opacity: 0, transform: "scale(0.6)", offset: 0.5 },
          { width: "0px", marginRight: `${-gap}px`, opacity: 0, transform: "scale(0.6)" },
        ],
        { duration: GO_MS, easing: "ease-in-out", fill: "forwards" },
      );
      await go.finished.catch(() => {});
    }
    onRemove?.(story);
  };

  const inside = (key: string) => {
    const month = rooms.find((r) => r.key === key);
    return (
      month && (
        <MonthRoom
          room={month}
          onPick={(thing, from) => {
            keepsake.current?.(thing, from);
            play("tick");
            markListSeen();
          }}
        />
      )
    );
  };

  const index = rooms.findIndex((r) => r.key === room);
  // With one tree there is nothing to choose from, and no sign.
  const several = !room && years.length > 1;
  const count = several ? rooms.flatMap((r) => r.weeks.flat()) : room ? rooms[index].weeks.flat() : null;
  const line = failed ?? (count ? ((room && year === latest && hint) || tally(count)) : undefined);
  const title = room ? monthName(room) + (year === latest ? "" : ` ${year}`) : several ? year : "Your treehouse";

  return (
    <div ref={house} className="house" data-look={look ?? undefined} data-moving={shown.moving || undefined} data-room={room ? "" : undefined}>
      {look && (
        <div inert={room !== null && !wide && !shown.moving} className="place place-tree" data-behind={(room !== null && !shown.moving && !wide) || undefined}>
          {wide ? (
            <Climb key={year} grows={year === latest} rooms={rooms} look={look} closer={closer} room={room} ref={climber} onLeave={leaveFor} onZoom={zoomTo} onEnter={(key, el) => void enter(key, el)} />
          ) : (
            <Trunk key={year} grows={year === latest} rooms={rooms} look={look} room={room} onEnter={(key, el) => void enter(key, el)} />
          )}
        </div>
      )}
      {[shown.leaving, shown.room].map(
        (key, i) =>
          key !== null && (
            <div
              key={key}
              inert={i === 0}
              className="place month"
              style={{ "--origin": step?.origin ?? "50% 60%" } as CSSProperties}
              data-move={shown.moving ? `${i ? "to" : "from"}-${step?.way}` : undefined}
              onAnimationEnd={(e) => {
                if (e.target === e.currentTarget) setShown(still);
              }}
            >
              {inside(key)}
            </div>
          ),
      )}

      {look && room && wide && <RoomEdge hidden={shown.moving} />}
      <div ref={bar} className="house-bar" data-far={at === whole ? "" : undefined}>
        <button
          type="button"
          aria-label={room ? (wide ? "Close this month" : "Back to the tree") : "See the whole tree"}
          className={`${ROUND} house-back`}
          onClick={() => {
            play("tick");
            if (room) move(closer && wide ? near : whole, "out");
            else climber.current?.away();
          }}
        >
          <Icon name={room && wide ? "close" : "back"} weight={2.2} />
        </button>
        {/* The tree needs no sign. Only a screen reader is told where it is. */}
        <div className={line ? `house-sign ${several ? "mr-0!" : ""}` : "sr-only"} role="status">
          <h1 className="text-[17px] leading-[1.2] font-semibold">{title}</h1>
          {line && <p className="text-[13px] leading-[1.25]">{line}</p>}
        </div>
        {(index >= 0 || several) &&
          ([-1, 1] as const).map((d) => {
            const to = room ? rooms[index + d]?.key : years[years.indexOf(year) + d];
            return (
              <button
                key={d}
                type="button"
                disabled={!to}
                aria-label={room ? (d < 0 ? "Month before" : "Next month") : d < 0 ? "Year before" : "Next year"}
                className={ROUND}
                onClick={() => {
                  if (!to) return;
                  if (!room) return visit(to);
                  play("tick");
                  move(to, d < 0 ? "before" : "next");
                }}
              >
                <span className={d > 0 ? "rotate-180" : ""}>
                  <Icon name="back" weight={2.2} />
                </span>
              </button>
            );
          })}
      </div>
      {look && (wide || (!room && !shown.moving)) && (
        <>
          <SideLink href="/house/jar" label="Your jar of good moments" name="Your jar" className="house-jar" hover="lidLoose" open="jar">
            <JarPicture />
          </SideLink>
          <SideLink href="/passport" label="Your passport" name="Passport" className="house-passport" hover="flip" open="page">
            <PassportPicture />
          </SideLink>
          {acorns > 0 && (
            <p className="house-acorns">
              <Acorn size={44} />
              <span>
                {acorns} hidden {acorns === 1 ? "acorn" : "acorns"} found
              </span>
            </p>
          )}
        </>
      )}
      <Keepsake ref={keepsake} onRemove={onRemove && remove} />
    </div>
  );
}
