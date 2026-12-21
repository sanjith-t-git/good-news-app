"use client";

import { useRef, useState } from "react";
import { placeName, regionLabel, togglePlace } from "@/lib/present";
import { play } from "@/lib/sound";
import { WORLD_REGIONS, type WorldRegion } from "@/lib/taxonomy";
import { Icon } from "./icons";
import { closeSheet, Sheet } from "./sheet";

type Places = Partial<Record<WorldRegion, string[]>>;

export const nameOfPlace = (place: string) => regionLabel(place) ?? placeName(place).name;

/** One name, or how many there are. */
export const inShort = (names: string[], many: string) =>
  names.length > 1 ? `${names.length} ${many}` : names[0];

/** The countries that have stories, and a function that looks them up. */
export function usePlaces() {
  const [places, setPlaces] = useState<Places>({});
  const find = async () => {
    try {
      const res = await fetch("/api/stories?places=1");
      if (res.ok) setPlaces(await res.json());
    } catch {
      // The regions still work without the countries.
    }
  };
  return [places, find] as const;
}

export function PlaceRows({
  places,
  picked,
  onPick,
}: {
  places: Places;
  picked: string[];
  onPick: (picked: string[]) => void;
}) {
  const row = (key: string, label: string, lead: React.ReactNode, on: boolean, next: () => string[]) => (
    <button
      key={key}
      type="button"
      aria-pressed={on}
      onClick={() => onPick(next())}
      className={`flex min-h-[52px] w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left transition-transform active:scale-[0.98] ${on ? "bg-soft font-semibold" : ""}`}
    >
      {lead}
      <span className="min-w-0 flex-1 text-[15px] leading-[1.3]">{label}</span>
      {on && <Icon name="check" size={20} weight={2.4} />}
    </button>
  );
  const tile = (file: string) => (
    <span className="art art-thumb size-[52px] flex-none">
      {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing */}
      <img src={`/places/${file}.svg`} alt="" width={120} height={120} />
    </span>
  );

  return (
    <>
      {row("anywhere", "Anywhere", tile("world"), !picked.length, () => [])}
      {WORLD_REGIONS.map((r) => {
        const codes = places[r.slug] ?? [];
        const countries = codes
          .map((code) => ({ code, ...placeName(code) }))
          .filter((c) => c.flag)
          .sort((a, b) => a.name.localeCompare(b.name));
        const toggle = (place: string) => () => togglePlace(picked, place, r.slug, codes);
        return (
          <section key={r.slug} aria-label={r.label} className="border-t-[1.5px] border-line pt-1">
            {row(
              r.slug,
              `All of ${r.slug === "middle_east" ? "the " : ""}${r.label}`,
              tile(r.slug),
              picked.includes(r.slug),
              toggle(r.slug),
            )}
            {countries.map((c) =>
              row(
                c.code,
                c.name,
                <span aria-hidden="true" className="w-[52px] flex-none text-center text-[26px] leading-none">
                  {c.flag}
                </span>,
                picked.includes(c.code),
                toggle(c.code),
              ),
            )}
          </section>
        );
      })}
    </>
  );
}

/** The buttons under a list of choices. Each tap counts at once, so the yellow one only closes. */
export function SheetFoot({ onClear, onDone }: { onClear?: () => void; onDone: () => void }) {
  return (
    <>
      {onClear && (
        <button type="button" onClick={onClear} className="btn btn-ghost">
          Clear
        </button>
      )}
      <button type="button" onClick={onDone} className="btn btn-sun flex-1">
        Show stories
      </button>
    </>
  );
}

export function PlacePicker({ picked, onPick }: { picked: string[]; onPick: (picked: string[]) => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [places, findPlaces] = usePlaces();
  const names = picked.map(nameOfPlace);
  const pick = (next: string[]) => {
    if (!next.length && !picked.length) return;
    play("tick");
    onPick(next);
  };
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Place: ${names.join(", ") || "Anywhere"}`}
        onClick={() => {
          sheet.current?.showModal();
          void findPlaces();
        }}
        className="flex min-h-11 min-w-0 items-center gap-1.5 px-1 text-[15px] font-semibold"
      >
        <Icon name="pin" size={20} />
        <span className="truncate">{inShort(names, "places") ?? "Anywhere"}</span>
        <Icon name="down" size={18} />
      </button>
      <Sheet
        sheet={sheet}
        id="places-title"
        title="Where in the world?"
        foot={
          <SheetFoot
            onClear={picked.length ? () => pick([]) : undefined}
            onDone={() => closeSheet(sheet.current)}
          />
        }
      >
        <PlaceRows places={places} picked={picked} onPick={pick} />
      </Sheet>
    </>
  );
}
