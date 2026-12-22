"use client";

import { useState, type RefObject } from "react";
import { shapeOf } from "@/lib/house";
import { localDay } from "@/lib/keeps";
import { MORE_MAX, PICTURES, TEXT_MAX, tidy, useInAccount, type Draft, type Moment } from "@/lib/moments";
import { play } from "@/lib/sound";
import { Sheet } from "../sheet";

const dayBefore = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

function Form({ moment, onSave, onRemove }: Omit<Parameters<typeof Write>[0], "sheet" | "visit">) {
  const inAccount = useInAccount();
  const [today] = useState(() => localDay());
  const yesterday = dayBefore(today);
  const [draft, setDraft] = useState<Draft>(moment ?? { day: today, text: "", more: "", picture: PICTURES[0][0] });
  const [otherDay, setOtherDay] = useState(moment !== null && moment.day !== today && moment.day !== yesterday);
  const [failed, setFailed] = useState(false);
  const [sure, setSure] = useState(false);
  const change = (some: Partial<Draft>) => setDraft({ ...draft, ...some });
  const box = "w-full rounded-[14px] border-[1.5px] border-line bg-bg px-3.5 py-3 text-[17px] leading-[1.45] text-ink";
  const pictures: readonly (readonly [Draft["picture"], string])[] = PICTURES.some(([name]) => name === draft.picture)
    ? PICTURES
    : [[draft.picture, "The one it has"], ...PICTURES];

  return (
    <form
      className="flex flex-col gap-4 px-1 pt-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (tidy(draft)) setFailed(!onSave(draft));
      }}
    >
      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        What good thing happened?
        <textarea
          rows={3}
          maxLength={TEXT_MAX}
          value={draft.text}
          onChange={(e) => change({ text: e.target.value })}
          className={`${box} resize-none font-normal`}
        />
      </label>
      <label className="flex flex-col gap-2 text-[15px] font-semibold">
        <span>
          A little more <span className="font-normal text-muted">(if you like)</span>
        </span>
        <input type="text" maxLength={MORE_MAX} value={draft.more} onChange={(e) => change({ more: e.target.value })} className={`${box} font-normal`} />
      </label>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-[15px] font-semibold">When?</legend>
        {(
          [
            ["Today", !otherDay && draft.day === today, today],
            ["Yesterday", !otherDay && draft.day === yesterday, yesterday],
            ["Another day", otherDay, null],
          ] as const
        ).map(([name, on, day]) => (
          <button
            key={name}
            type="button"
            aria-pressed={on}
            className={`btn ${on ? "btn-sun" : "btn-ghost"} px-4`}
            onClick={() => {
              play("tick");
              setOtherDay(day === null);
              if (day) change({ day });
            }}
          >
            {name}
          </button>
        ))}
        {otherDay && (
          <input
            type="date"
            aria-label="The day it happened"
            max={today}
            value={draft.day}
            onChange={(e) => e.target.value && change({ day: e.target.value })}
            className={`${box} min-h-[50px]`}
          />
        )}
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="mb-2 text-[15px] font-semibold">Pick a picture for it</legend>
        <div className="picks">
          {pictures.map(([name, label]) => (
            <button
              key={name}
              type="button"
              aria-label={label}
              aria-pressed={draft.picture === name}
              className="pick"
              onClick={() => {
                play("tick");
                change({ picture: name });
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing */}
              <img src={`/${shapeOf(name) ? "souvenirs" : "art"}/${name}.svg`} alt="" loading="lazy" width={60} height={56} className="size-full rounded-md object-contain" />
            </button>
          ))}
        </div>
      </fieldset>
      <p className="text-center text-[14px] text-muted">{inAccount ? "Only you can open this. It's saved in your account." : "Only you can see this. It stays on this device."}</p>
      {moment && (
        <button
          type="button"
          className="btn btn-ghost min-h-[50px]"
          onClick={() => {
            play("tick");
            if (sure) onRemove();
            else setSure(true);
          }}
        >
          {sure ? "Yes, take it out for good" : "Take it out for good"}
        </button>
      )}
      {/* Stays in view under the part that scrolls, over the panel's own room at the bottom. */}
      <div className="sticky -bottom-[max(20px,env(safe-area-inset-bottom))] z-[1] -mx-4 -mb-[max(20px,env(safe-area-inset-bottom))] flex flex-col gap-3 border-t-[1.5px] border-line bg-(--card) px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))]">
        {failed && (
          <p role="alert" className="text-[15px] leading-[1.45] font-semibold">
            This browser couldn&apos;t save it, so it isn&apos;t in your jar yet. It may be full, or in private mode.
          </p>
        )}
        <button type="submit" disabled={!tidy(draft)} className="btn btn-sun w-full min-h-[52px] text-[17px] disabled:text-(--on-sun)/50">
          {moment ? "Save the change" : "Drop it in the jar"}
        </button>
      </div>
    </form>
  );
}

/** Where a moment is written, or changed when there is one already. */
export function Write({
  sheet,
  visit,
  moment,
  onSave,
  onRemove,
}: {
  sheet: RefObject<HTMLDialogElement | null>;
  /** Another number each time it opens, so it starts afresh. */
  visit: number;
  moment: Moment | null;
  /** False if it could not be saved. */
  onSave: (draft: Draft) => boolean;
  onRemove: () => void;
}) {
  return (
    <Sheet sheet={sheet} id="write" title={moment ? "Change it" : "Something good"}>
      {visit > 0 && <Form key={visit} moment={moment} onSave={onSave} onRemove={onRemove} />}
    </Sheet>
  );
}
