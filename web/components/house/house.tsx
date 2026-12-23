"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useAcorns } from "@/lib/acorns";
import { monthName, roomsOf, tally, timeOfDay, type Thing, type TimeOfDay } from "@/lib/house";
import { goingFromHouse } from "@/lib/house-visit";
import { useWide } from "@/lib/layout";
import { play } from "@/lib/sound";
import { markListSeen } from "@/lib/visit";
import { Acorn } from "../acorn";
import { Icon } from "../icons";
import { menuPicked } from "../page-slide";
import { Climb, type Climber, forgetSpot, Trunk } from "./climb";
import { JarPicture } from "./jar-picture";
import { Keepsake, type PickUp } from "./keepsake";
import { LOOKS } from "./looks";
import { MonthRoom } from "./month-room";
import { PassportLink } from "./passport-link";
import { RoomEdge } from "./room-edge";
import { pictureOf } from "./thing";

// Where the reader is, kept in the address: "" is in front of the whole tree, "tree" is close up, and
// 2027-06 is that month's room. So the phone's own back button walks out of the house, and coming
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
const DIVE_MS = 240;

/** The way to the jar. Its lid opens under a mouse, and a tap goes in through the opening. */
function JarLink() {
  const router = useRouter();
  const going = useRef(0);
  useEffect(() => () => {
    clearTimeout(going.current);
    going.current = 0;
  }, []);
  return (
    <Link
      href="/house/jar"
      prefetch
      aria-label="Your jar of good moments"
      className="house-jar"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse" && !going.current) play("lidLoose");
      }}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        if (going.current) return;
        play("jar");
        const enter = () => {
          going.current = 0;
          if (location.pathname !== "/house") return;
          goingFromHouse();
          menuPicked();
          router.push("/house/jar");
        };
        if (calm()) return enter();
        const jar = e.currentTarget;
        jar.dataset.open = "";
        const dive = jar.querySelector("svg")!.animate(
          [{ transform: "none", opacity: 1 }, { transform: "scale(1.12)", opacity: 1, offset: 0.4 }, { transform: "translateY(18px) scale(2.3)", opacity: 0 }],
          { duration: DIVE_MS + 60, easing: "ease-in", fill: "forwards" },
        );
        going.current = window.setTimeout(enter, DIVE_MS);
        // As it was, for the way back.
        setTimeout(() => {
          dive.cancel();
          delete jar.dataset.open;
        }, 1200);
      }}
    >
      <JarPicture />
      <span aria-hidden="true">Your jar</span>
    </Link>
  );
}

export function House({ things, today, hint }: { things: Thing[]; today: string; hint?: string }) {
  const rooms = useMemo(() => roomsOf(things, today), [things, today]);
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
  const room = rooms.some((r) => r.key === asked) ? asked : null;
  // On a wide screen a room opens at the side, and the tree beside it can still be used. Only there does
  // the tree have a second, closer view.
  const wide = useWide() ?? false;
  const at = room ?? (wide && asked === TREE ? TREE : "");
  // Which of the two views of the tree is behind the room, and is there again on the way out.
  const [closer, setCloser] = useState(at !== "");
  if (!room && closer !== (at === TREE)) setCloser(at === TREE);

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
  // The button and the sign move with the camera. The page itself only hears of it once that stands still.
  const bar = useRef<HTMLDivElement>(null);
  const climber = useRef<Climber>(null);
  const leaveFor = (closer: boolean) => bar.current?.toggleAttribute("data-far", !closer);
  const zoomTo = (closer: boolean) => {
    const address = addressOf(closer ? TREE : "");
    if (location.pathname + location.search !== address) history.replaceState(null, "", address);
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
  const title = room ? monthName(room) : "Your treehouse";
  // Outside there is a line for each of the two views, in the same place, so that one can turn into the other.
  const far = hint ?? (wide ? "Click a month to open it" : "Tap a month to go in");
  const lines = room ? [hint ?? tally(rooms[index].weeks.flat())] : wide ? [far, "Tap a month to go in"] : [far];

  return (
    <div ref={house} className="house" data-look={look ?? undefined} data-moving={shown.moving || undefined} data-room={room ? "" : undefined}>
      {look && (
        <div inert={room !== null && !wide && !shown.moving} className="place place-tree" data-behind={(room !== null && !shown.moving && !wide) || undefined}>
          {wide ? (
            <Climb rooms={rooms} look={look} closer={closer} room={room} ref={climber} onLeave={leaveFor} onZoom={zoomTo} onEnter={(key, el) => void enter(key, el)} />
          ) : (
            <Trunk rooms={rooms} look={look} room={room} onEnter={(key, el) => void enter(key, el)} />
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
      {room && wide && (
        <div className="house-bar house-bar-tree">
          <div className="house-sign">
            <p className="text-[17px] leading-[1.2] font-semibold">Your treehouse</p>
            <p className="text-[13px] leading-[1.25]">Click a month to open it</p>
          </div>
        </div>
      )}
      <div ref={bar} className="house-bar" data-far={at ? undefined : ""}>
        <button
          type="button"
          aria-label={room ? (wide ? "Close this month" : "Back to the tree") : "See the whole tree"}
          className={`${ROUND} house-back`}
          onClick={() => {
            play("tick");
            if (room) move(closer && wide ? TREE : "", "out");
            else climber.current?.away();
          }}
        >
          <Icon name={room && wide ? "close" : "back"} weight={2.2} />
        </button>
        <div className="house-sign" role="status">
          <h1 className="text-[17px] leading-[1.2] font-semibold">{title}</h1>
          <p className="house-lines text-[13px] leading-[1.25]">
            {lines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </p>
        </div>
        {index >= 0 &&
          ([-1, 1] as const).map((d) => {
            const to = rooms[index + d]?.key;
            return (
              <button
                key={d}
                type="button"
                disabled={!to}
                aria-label={d < 0 ? "Month before" : "Next month"}
                className={ROUND}
                onClick={() => {
                  if (!to) return;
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
          <JarLink />
          <PassportLink />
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
      <Keepsake ref={keepsake} />
    </div>
  );
}
