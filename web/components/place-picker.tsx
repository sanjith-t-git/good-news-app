"use client";

import { useRef, useState } from "react";
import { placeName, regionLabel } from "@/lib/present";
import { play } from "@/lib/sound";
import { WORLD_REGIONS, type WorldRegion } from "@/lib/taxonomy";
import { Icon } from "./icons";

type Places = Partial<Record<WorldRegion, string[]>>;

const CLOSE_AFTER = 90; // pixels pulled down

export function PlacePicker({ place, onPick }: { place?: string; onPick: (place?: string) => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const pull = useRef<number | null>(null);
  const [places, setPlaces] = useState<Places>({});

  const open = async () => {
    sheet.current?.showModal();
    try {
      const res = await fetch("/api/stories?places=1");
      if (res.ok) setPlaces(await res.json());
    } catch {
      // The regions still work without the countries.
    }
  };
  const close = () => sheet.current?.close();
  const pick = (next?: string) => {
    close();
    if (next === place) return;
    play("tick");
    onPick(next);
  };
  const name = !place ? "Anywhere" : (regionLabel(place) ?? placeName(place).name);

  const row = (key: string, label: string, lead: React.ReactNode, value?: string) => {
    const on = value === place;
    return (
      <button
        key={key}
        type="button"
        aria-pressed={on}
        onClick={() => pick(value)}
        className={`flex min-h-[52px] w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left transition-transform active:scale-[0.98] ${on ? "bg-soft font-semibold" : ""}`}
      >
        {lead}
        <span className="min-w-0 flex-1 text-[15px] leading-[1.3]">{label}</span>
        {on && <Icon name="check" size={20} weight={2.4} />}
      </button>
    );
  };
  const tile = (file: string) => (
    <span className="art art-thumb size-[52px] flex-none">
      {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing */}
      <img src={`/places/${file}.svg`} alt="" width={120} height={120} />
    </span>
  );

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Place: ${name}`}
        onClick={open}
        className="flex min-h-11 min-w-0 items-center gap-1.5 px-1 text-[15px] font-semibold"
      >
        <Icon name="pin" size={20} />
        <span className="truncate">{name}</span>
        <Icon name="down" size={18} />
      </button>
      <dialog
        ref={sheet}
        aria-labelledby="places-title"
        className="sheet"
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className="flex max-h-[82dvh] flex-col">
          <div
            className="flex-none touch-none px-4 pt-2.5 pb-2"
            onPointerDown={(e) => {
              if ((e.target as Element).closest("button")) return;
              pull.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (pull.current === null || !sheet.current) return;
              sheet.current.style.translate = `0 ${Math.max(0, e.clientY - pull.current)}px`;
            }}
            onPointerUp={(e) => {
              if (pull.current === null || !sheet.current) return;
              const far = e.clientY - pull.current > CLOSE_AFTER;
              pull.current = null;
              sheet.current.style.translate = "";
              if (far) close();
            }}
            onPointerCancel={() => {
              pull.current = null;
              if (sheet.current) sheet.current.style.translate = "";
            }}
          >
            <span aria-hidden="true" className="mx-auto block h-[5px] w-11 rounded-full bg-line" />
            <div className="flex items-center justify-between pt-1.5">
              <h2 id="places-title" className="text-[22px]">
                Where in the world?
              </h2>
              <button type="button" aria-label="Close" onClick={close} className="flex size-11 items-center justify-center">
                <Icon name="close" weight={2.2} />
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1 overflow-y-auto overscroll-contain px-3 pb-[max(20px,env(safe-area-inset-bottom))]">
            {row("anywhere", "Anywhere", tile("world"))}
            {WORLD_REGIONS.map((r) => {
              const countries = (places[r.slug] ?? [])
                .map((code) => ({ code, ...placeName(code) }))
                .filter((c) => c.flag)
                .sort((a, b) => a.name.localeCompare(b.name));
              return (
                <section key={r.slug} aria-label={r.label} className="border-t-[1.5px] border-line pt-1">
                  {row(r.slug, `All of ${r.slug === "middle_east" ? "the " : ""}${r.label}`, tile(r.slug), r.slug)}
                  {countries.map((c) =>
                    row(
                      c.code,
                      c.name,
                      <span aria-hidden="true" className="w-[52px] flex-none text-center text-[26px] leading-none">
                        {c.flag}
                      </span>,
                      c.code,
                    ),
                  )}
                </section>
              );
            })}
          </div>
        </div>
      </dialog>
    </>
  );
}
