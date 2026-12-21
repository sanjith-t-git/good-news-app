"use client";

// Everything a reader sees about notifications: the question after the first follow, the settings,
// and the bell that mutes one story.

import { useEffect, useRef, useState } from "react";
import { useFollows } from "@/lib/follows";
import { hourName } from "@/lib/present";
import { closeOffer, setPrefs, toggleMuted, turnOff, turnOn, usePrefs, usePush, usePushOffer, usePushOn } from "@/lib/push";
import { Icon } from "./icons";
import { Steps } from "./install";

const WORD_MS = 6000;
const FAILED = "That didn't work. Check your connection, then try again.";
const BLOCKED = "Notifications are blocked for Goody. You can allow them in your phone's settings.";

/** Comes up once, after the first follow. */
export function PushInvite() {
  const offering = usePushOffer();
  const push = usePush(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [word, setWord] = useState<string | null>(null);
  useEffect(() => {
    if (!word) return;
    const timer = setTimeout(() => setWord(null), WORD_MS);
    return () => clearTimeout(timer);
  }, [word]);

  const phone = push === "install";
  const no = () => {
    closeOffer();
    setWord("No problem. You can turn them on any time in your account settings.");
  };
  const yes = async () => {
    if (phone) {
      closeOffer();
      sheet.current?.showModal();
      return;
    }
    setBusy(true);
    const result = await turnOn().catch(() => "failed" as const);
    setBusy(false);
    closeOffer();
    setWord(result === "on" ? "Done. We'll tell you when this story moves." : result === "no" ? "No problem. Notifications stay off." : FAILED);
  };

  return (
    <>
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabs)+12px)] z-[9] mx-auto max-w-[480px] px-4">
        {offering && (
          <div className="undo pointer-events-auto flex flex-col gap-3 rounded-[14px] border-[1.5px] border-[#8fa598] bg-head p-3.5 text-head-ink">
            <div className="flex items-center gap-3">
              <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-sun text-on-sun">
                <Icon name="bell" size={26} />
              </span>
              <p className="text-[15px] leading-[1.4]">
                <b className="block font-semibold">Hear when this story moves?</b>
                <span className="text-head-muted">
                  {phone
                    ? "Your iPhone allows this once Goody is on your home screen. Sign in to bring your stories along."
                    : "Only when something really happens. Never at night, and at most 3 a day."}
                </span>
              </p>
            </div>
            <div className="flex gap-2.5">
              <button type="button" onClick={no} className="btn flex-1" style={{ border: "var(--chip-border)" }}>
                No thanks
              </button>
              <button type="button" disabled={busy} onClick={() => void yes()} className="btn btn-sun flex-1 disabled:opacity-60">
                {phone ? "Show me how" : busy ? "Turning on" : "Tell me"}
              </button>
            </div>
          </div>
        )}
        {!offering && word && (
          <p className="undo rounded-[14px] border-[1.5px] border-[#8fa598] bg-head px-4 py-3.5 text-[15px] leading-[1.4] text-head-ink">{word}</p>
        )}
      </div>
      <Steps sheet={sheet} how="ios" name="push" />
    </>
  );
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MOST = [1, 2, 3, 5];

function Hour({ label, value, onPick }: { label: string; value: number; onPick: (hour: number) => void }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onPick(Number(e.target.value))}
      className="min-h-11 rounded-full border-[1.5px] border-line bg-soft px-3 text-[14px] text-ink"
    >
      {HOURS.map((h) => (
        <option key={h} value={h}>
          {hourName(h)}
        </option>
      ))}
    </select>
  );
}

/** In the settings. Not there at all while the site has nothing to send with. */
export function NotifyRow() {
  const push = usePush();
  const { quiet, most } = usePrefs();
  const sheet = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (push === "loading" || push === "hidden") return null;

  const on = push === "on";
  const line = failed
    ? FAILED
    : {
        install: "Your iPhone allows them once Goody is on your home screen.",
        unsupported: "This browser can't show them.",
        blocked: BLOCKED,
        off: "Hear when a story you follow moves.",
        on: "Only when a story you follow really moves.",
      }[push];
  const words = (
    <>
      <Icon name="bell" size={22} />
      <span className="flex flex-1 flex-col gap-0.5">
        Notifications
        <span id="notify-line" role={failed ? "alert" : undefined} className="text-[13px] leading-[1.4] text-muted">
          {line}
        </span>
      </span>
    </>
  );
  const row = "flex min-h-[68px] w-full items-center gap-3 border-t-[1.5px] border-line py-2.5 text-left text-[15px]";
  if (push === "unsupported" || push === "blocked") return <div className={row}>{words}</div>;
  if (push === "install") {
    return (
      <>
        <button type="button" onClick={() => sheet.current?.showModal()} className={row}>
          {words}
          <span className="-rotate-90">
            <Icon name="down" size={20} />
          </span>
        </button>
        <Steps sheet={sheet} how="ios" name="notify" />
      </>
    );
  }

  const flip = async () => {
    setBusy(true);
    setFailed(false);
    if (on) await turnOff();
    else setFailed((await turnOn().catch(() => "failed")) === "failed");
    setBusy(false);
  };
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Notifications"
        aria-describedby="notify-line"
        aria-busy={busy}
        disabled={busy}
        onClick={() => void flip()}
        className={`${row} disabled:opacity-60`}
      >
        {words}
        <span className={`toggle ${on ? "bg-go" : "bg-line"}`}>
          <span style={{ transform: on ? "translateX(20px)" : undefined }} />
        </span>
      </button>
      {on && (
        <div className="flex flex-col gap-2.5 pb-3.5 pl-[34px] text-[15px]">
          <div role="group" aria-label="Quiet hours" className="flex flex-wrap items-center gap-2">
            <span className="flex-1">Quiet from</span>
            <span className="flex items-center gap-2">
              <Hour label="Quiet from" value={quiet[0]} onPick={(h) => setPrefs({ quiet: [h, quiet[1]] })} />
              to
              <Hour label="Quiet until" value={quiet[1]} onPick={(h) => setPrefs({ quiet: [quiet[0], h] })} />
            </span>
          </div>
          <div role="radiogroup" aria-label="Most in a day" className="flex items-center gap-2">
            <span aria-hidden="true" className="flex-1">
              Most in a day
            </span>
            <span className="flex rounded-full bg-soft p-[3px]">
              {MOST.map((n) => (
                <label key={n} className="theme-pick" style={{ minWidth: 44 }}>
                  <input type="radio" name="most" value={n} checked={most === n} onChange={() => setPrefs({ most: n })} className="sr-only" />
                  {n}
                </label>
              ))}
            </span>
          </div>
        </div>
      )}
    </>
  );
}

/** Mutes one followed story. Only there when notifications are on. */
export function BellButton({ id, title }: { id: number; title: string }) {
  const on = usePushOn();
  const { muted } = usePrefs();
  const follows = useFollows();
  if (!on || !follows?.includes(id)) return null;
  const quiet = muted.includes(id);
  return (
    <button
      type="button"
      aria-pressed={!quiet}
      aria-label={`Notifications for this story: ${title}`}
      onClick={() => toggleMuted(id)}
      className={`btn btn-ghost relative z-[1] size-11 flex-none p-0 ${quiet ? "text-muted" : ""}`}
    >
      <Icon name={quiet ? "bellOff" : "bell"} size={21} weight={2} />
    </button>
  );
}
