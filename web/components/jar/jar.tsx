"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lookOf } from "@/lib/envelopes";
import { cameFromHouse } from "@/lib/house-visit";
import { addMoment, changeMoment, inJar, longDay, removeMoment, useMoments, type Moment } from "@/lib/moments";
import { play } from "@/lib/sound";
import { Icon } from "../icons";
import { closeSheet, Sheet } from "../sheet";
import { EnvelopePatterns, SmallEnvelope } from "./envelope";
import { Letter } from "./letter";
import { calm, Pile, type Spot } from "./pile";
import { Write } from "./write";

const GLASS = "M52 62h196q26 14 26 46v186q0 40-40 40H66q-40 0-40-40V108q0-32 26-46z";
const NONE: Moment[] = [];

/** The jar on its table, with a letter for every good moment the reader wrote down. */
export function Jar() {
  const saved = useMoments();
  const moments = saved ?? NONE;
  const router = useRouter();
  const [latest, setLatest] = useState<string>(); // just written, so it is in the jar even when it's full
  const letters = useMemo(() => (saved ? inJar(saved, undefined, latest) : NONE), [saved, latest]);
  const [out, setOut] = useState<{ id: string; from: Spot } | null>(null);
  const [writing, setWriting] = useState<{ visit: number; id: string | null }>({ visit: 0, id: null });
  const [lidUp, setLidUp] = useState(false);
  const whole = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  const lid = useRef<HTMLButtonElement>(null);
  const sparks = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDialogElement>(null);
  const pile = useRef<Pile | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const lastLuck = useRef<string>(undefined);
  const opened = out && moments.find((m) => m.id === out.id);

  const later = (ms: number, what: () => void) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      what();
    }, ms);
    timers.current.add(timer);
  };

  /** Turns the lid on its hinge. */
  const swing = (up: boolean) => {
    const e = lid.current;
    if (!e) return;
    const from = getComputedStyle(e).transform;
    e.getAnimations().forEach((a) => a.cancel());
    e.style.transform = up ? "rotate(68deg)" : "none";
    if (calm()) return;
    e.animate(
      up
        ? [{ transform: from }, { transform: "rotate(77deg)", offset: 0.55 }, { transform: "rotate(65deg)", offset: 0.8 }, { transform: "rotate(68deg)" }]
        : [{ transform: from, easing: "ease-in" }, { transform: "rotate(0deg)", offset: 0.6 }, { transform: "rotate(5deg)", offset: 0.78 }, { transform: "rotate(0deg)" }],
      { duration: up ? 460 : 420, easing: "ease-out" },
    );
  };
  /** Up for a letter to pass, unless the reader left it open. */
  const letThrough = (after: number, open: number) => {
    if (lidUp) return;
    if (after) later(after, () => swing(true));
    else swing(true);
    later(after + open, () => swing(false));
  };

  const pick = (id: string) => {
    const m = moments.find((o) => o.id === id);
    const p = pile.current;
    if (!m || !p || opened) return;
    letThrough(0, 640);
    setOut({ id, from: p.take(id) ?? p.neck(lookOf(m.look).size) });
  };
  const pickNow = useRef(pick);
  useEffect(() => {
    pickNow.current = pick;
  });

  useEffect(() => {
    const p = new Pile(glass.current!, (id) => pickNow.current(id));
    const waiting = timers.current;
    pile.current = p;
    // It is set down on the table: a short fall, and one small bounce.
    if (!calm()) {
      whole.current!.animate(
        [
          { transform: "translateY(-34px)", easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
          { transform: "translateY(0) scale(1.012, 0.985)", offset: 0.42, easing: "cubic-bezier(0.2, 0.6, 0.5, 1)" },
          { transform: "translateY(-8px)", offset: 0.64, easing: "cubic-bezier(0.5, 0, 0.8, 0.5)" },
          { transform: "translateY(0) scale(1.005, 0.994)", offset: 0.86, easing: "ease-out" },
          { transform: "none" },
        ],
        { id: "set-down", duration: 620 },
      );
    }
    return () => {
      p.stop();
      pile.current = null;
      waiting.forEach(clearTimeout);
      waiting.clear();
    };
  }, []);

  const ready = saved !== null;
  useEffect(() => {
    if (ready) pile.current?.sync(letters.map((m) => ({ id: m.id, size: lookOf(m.look).size })));
  }, [ready, letters]);

  const write = (id: string | null) => {
    play("tick");
    setWriting({ visit: writing.visit + 1, id });
    sheet.current?.showModal();
  };

  const turnLid = () => {
    play(lidUp ? "lidDown" : "lidUp");
    setLidUp(!lidUp);
    swing(!lidUp);
    if (lidUp || calm()) return;
    pile.current?.hop();
    [...(sparks.current?.children ?? [])].forEach((e, i) => {
      const x = (i - 2.5) * 30;
      const y = -70 - (i % 3) * 34;
      e.animate(
        [
          { opacity: 0, transform: "translate(0, 20px) scale(0.3)" },
          { opacity: 1, transform: `translate(${x * 0.7}px, ${y * 0.75}px) scale(1) rotate(40deg)`, offset: 0.45 },
          { opacity: 0, transform: `translate(${x}px, ${y}px) scale(0.7) rotate(90deg)` },
        ],
        { duration: 950 + i * 70, delay: 90 + i * 35, easing: "ease-out" },
      );
    });
  };

  const surprise = () => {
    const others = moments.filter((m) => m.id !== lastLuck.current);
    const m = (others.length ? others : moments)[Math.floor(Math.random() * (others.length || 1))];
    lastLuck.current = m.id;
    pick(m.id);
  };

  const gone = useCallback((id: string) => {
    setOut(null);
    // Only a reader with a keyboard sees where they are again.
    pile.current?.drop(id)?.focus({ preventScroll: true });
  }, []);

  const count = moments.length;
  const line = saved === null ? "" : count ? `${count} good ${count === 1 ? "moment" : "moments"}` : "Nothing in it yet";
  return (
    <div className="jar-room">
      <EnvelopePatterns />
      <svg viewBox="0 0 120 120" aria-hidden="true" className="jar-lamp">
        <circle cx={60} cy={96} r={50} fill="#ffe9a8" opacity={0.22} />
        <path d="M60-40V84" stroke="#3b2b21" strokeWidth={3} />
        <path d="M34 106q4-28 26-28t26 28z" fill="#f2be3a" />
      </svg>
      <div className="house-bar">
        <Link
          href="/house"
          aria-label="Back to the tree"
          className="house-round"
          onClick={(e) => {
            play("tick");
            if (!cameFromHouse() || e.metaKey || e.ctrlKey) return;
            e.preventDefault();
            router.back();
          }}
        >
          <Icon name="back" weight={2.2} />
        </Link>
        <div className="house-sign" role="status">
          <h1 className="text-[17px] leading-[1.2] font-semibold">Your jar</h1>
          <p className="min-h-[1.25em] text-[13px] leading-[1.25]">{line}</p>
        </div>
        {letters.length < count && (
          <button
            type="button"
            className="house-sign !mr-0 flex-none !px-4 text-[15px] font-semibold"
            onClick={() => {
              play("tick");
              list.current?.showModal();
            }}
          >
            See all
          </button>
        )}
      </div>
      <div className="jar-table" />
      <div ref={whole} className="jar">
        <svg viewBox="0 0 300 350" aria-hidden="true" className="absolute inset-0 size-full">
          <path d={GLASS} fill="#dcebe4" opacity={0.34} />
        </svg>
        <div ref={glass} data-sound className="jar-inside" role="group" aria-label="Letters in the jar">
          {letters.map((m) => (
            <button
              key={m.id}
              type="button"
              data-letter={m.id}
              aria-label={`Letter from ${longDay(m.day)}`}
              className="jar-letter"
              // A tap is told apart from a push by the pile. This is for a keyboard or a screen reader.
              onClick={(e) => {
                if (e.detail === 0) pick(m.id);
              }}
            >
              <SmallEnvelope look={m.look} />
            </button>
          ))}
        </div>
        {saved !== null && !count && (
          <p className="jar-empty">
            Write down something good that happened to you. It becomes a letter to open again one day.
          </p>
        )}
        <svg viewBox="0 0 300 350" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
          <path d={GLASS} fill="none" stroke="#eef6f1" strokeWidth={6} strokeOpacity={0.85} />
          <path d="M46 116v140" stroke="#fff" strokeWidth={9} strokeLinecap="round" opacity={0.42} />
          <path d="M50 66q100 16 200 0" fill="none" stroke="#d4573f" strokeWidth={7} />
          <path
            d="M150 72q-26-20-34-4t34 4q26-20 34-4t-34 4l-14 26M150 72l16 24"
            fill="none"
            stroke="#d4573f"
            strokeWidth={6}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
        <div ref={sparks} aria-hidden="true" className="jar-sparks">
          {Array.from({ length: 6 }, (_, i) => (
            <svg key={i} viewBox="0 0 24 24">
              <path d="M12 1c1.5 7 4 9.5 11 11-7 1.5-9.5 4-11 11-1.5-7-4-9.5-11-11 7-1.5 9.5-4 11-11z" fill="#ffe08a" />
            </svg>
          ))}
        </div>
        <button
          ref={lid}
          type="button"
          aria-label={lidUp ? "Close the jar" : "Open the jar"}
          className="jar-lid"
          onClick={turnLid}
          onPointerEnter={(e) => {
            // It lifts a little under a mouse, to show that it opens.
            const still = e.pointerType === "mouse" && !lidUp && !calm() && !e.currentTarget.getAnimations().length;
            if (still) e.currentTarget.animate([{ transform: "none" }, { transform: "rotate(6deg)" }, { transform: "none" }], { duration: 320, easing: "ease-in-out" });
          }}
        >
          <svg viewBox="0 0 200 52" aria-hidden="true" className="block size-full overflow-visible">
            <rect y={6} width={200} height={40} rx={8} fill="#9a6a42" />
            <path d="M0 26h200" stroke="#7d5231" strokeWidth={3} />
            <path d="M8 11h184" stroke="#c08f5f" strokeWidth={3} strokeLinecap="round" opacity={0.7} />
          </svg>
        </button>
      </div>
      {saved !== null && (
        <div className="jar-buttons">
          {count > 0 && (
            <button type="button" className="jar-button flex-1 bg-[#f2be3a]" onClick={surprise}>
              Surprise me
            </button>
          )}
          <button type="button" className={`jar-button ${count ? "bg-white" : "flex-1 bg-[#f2be3a]"}`} onClick={() => write(null)}>
            Add a letter
          </button>
        </div>
      )}

      {out && opened && (
        <Letter
          key={out.id}
          moment={opened}
          from={out.from}
          neck={() => pile.current!.neck(lookOf(opened.look).size)}
          onLeaving={() => letThrough(720, 700)}
          onGone={() => gone(out.id)}
          onChange={() => write(out.id)}
        />
      )}
      <Write
        sheet={sheet}
        visit={writing.visit}
        moment={moments.find((m) => m.id === writing.id) ?? null}
        onSave={(draft) => {
          if (writing.id) {
            if (!changeMoment(writing.id, draft)) return false;
            play("follow");
          } else {
            const id = addMoment(draft);
            if (!id) return false;
            pile.current?.expect(id);
            setLatest(id);
            play("letterNew");
            letThrough(0, 720);
            later(330, () => pile.current?.drop(id));
          }
          closeSheet(sheet.current);
          return true;
        }}
        onRemove={() => {
          if (!writing.id || !removeMoment(writing.id)) return;
          play("unfollow");
          setOut(null);
          closeSheet(sheet.current);
        }}
      />
      <Sheet sheet={list} id="all-moments" title="All your good moments">
        <ul>
          {moments.map((m) => (
            <li key={m.id} className="border-t-[1.5px] border-line first:border-t-0">
              <button
                type="button"
                className="flex w-full flex-col gap-0.5 px-1 py-3 text-left"
                onClick={() => {
                  closeSheet(list.current);
                  pick(m.id);
                }}
              >
                <span className="text-[16px] leading-[1.35] font-semibold [overflow-wrap:anywhere]">{m.text}</span>
                <span className="text-[14px] text-muted">{longDay(m.day)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}
