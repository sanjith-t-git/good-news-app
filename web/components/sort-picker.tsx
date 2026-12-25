"use client";

import { useRef } from "react";
import { SORTS, type Sort } from "@/lib/present";
import { play } from "@/lib/sound";
import { Icon } from "./icons";
import { closeSheet, Sheet } from "./sheet";

type Pick = { picked?: Sort; onPick: (picked?: Sort) => void };

/** The orders to choose from, one of which is always on. */
export function SortRows({ picked, onPick }: Pick) {
  return SORTS.map(({ slug, label, line }) => {
    const on = slug === picked;
    return (
      <button
        key={label}
        type="button"
        aria-pressed={on}
        onClick={() => {
          if (!on) play("tick");
          onPick(slug);
        }}
        className={`flex min-h-[60px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left transition-transform active:scale-[0.98] ${on ? "bg-soft" : ""}`}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[16px] leading-[1.3] font-semibold">{label}</span>
          <span className="text-[14px] leading-[1.35] text-muted">{line}</span>
        </span>
        {on && <Icon name="check" size={20} weight={2.4} />}
      </button>
    );
  });
}

export function SortPicker({ picked, onPick }: Pick) {
  const sheet = useRef<HTMLDialogElement>(null);
  const { label } = SORTS.find((s) => s.slug === picked)!;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Order: ${label}`}
        onClick={() => sheet.current?.showModal()}
        className="flex min-h-11 flex-none items-center gap-1.5 px-1 text-[15px] font-semibold"
      >
        <Icon name="sort" size={20} />
        <span>{label}</span>
        <Icon name="down" size={18} />
      </button>
      <Sheet sheet={sheet} id="sort-title" title="Which stories first?">
        <SortRows
          picked={picked}
          onPick={(next) => {
            closeSheet(sheet.current);
            if (next !== picked) onPick(next);
          }}
        />
      </Sheet>
    </>
  );
}
