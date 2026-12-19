"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useRef } from "react";
import { asPlaces, asTopics, feedHref, toggleTopic, TOPIC_CHIPS, topicLabel, type Picks } from "@/lib/present";
import { play } from "@/lib/sound";
import { Icon } from "./icons";
import { inShort, nameOfPlace, PlaceRows, SheetFoot, usePlaces } from "./place-picker";
import { Sheet } from "./sheet";

function Picker({ topics, places }: Picks) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [known, findPlaces] = usePlaces();
  const subjects = topics.map((t) => topicLabel(t, true) ?? topicLabel(t)!);
  const names = places.map(nameOfPlace);
  const count = subjects.length + names.length;
  const on = count > 0;
  // Between the logo and the switch there is room for two short names, or a number.
  const brief = subjects.length && names.length && count > 2 ? `${count} filters` : null;
  const join = (parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ") || "All stories";

  const choose = (next: Partial<Picks>) => {
    const href = feedHref({ topics, places, ...next }, "/reels");
    if (href === feedHref({ topics, places }, "/reels")) return;
    play("tick");
    window.history.replaceState(null, "", href);
  };
  const chip = (label: string, pressed: boolean, next: Picks["topics"]) => (
    <button
      key={label}
      type="button"
      aria-pressed={pressed}
      onClick={() => choose({ topics: next })}
      className={`min-h-11 rounded-full px-4 text-sm ${pressed ? "bg-sun font-semibold text-on-sun" : "font-medium"}`}
      style={{ border: pressed ? "var(--sun-border)" : "var(--chip-border)" }}
    >
      {label}
    </button>
  );

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Filters: ${join([subjects.join(", "), names.join(", ")])}`}
        onClick={() => {
          sheet.current?.showModal();
          void findPlaces();
        }}
        className={`flex h-[46px] min-w-0 items-center gap-1.5 rounded-full px-3.5 text-sm ${on ? "bg-sun font-semibold text-on-sun" : "bg-head font-medium text-head-ink"}`}
        style={{ border: on ? "var(--sun-border)" : "var(--chip-border)" }}
      >
        <Icon name="filter" size={18} weight={2} />
        <span className="truncate">{brief ?? join([inShort(subjects, "topics"), inShort(names, "places")])}</span>
      </button>
      <Sheet
        sheet={sheet}
        id="filters-title"
        title="Which stories?"
        foot={
          <SheetFoot
            onClear={on ? () => choose({ topics: [], places: [] }) : undefined}
            onDone={() => sheet.current?.close()}
          />
        }
      >
        <section aria-label="Topics" className="flex flex-wrap gap-2 px-1 pt-1 pb-4">
          {chip("All", !topics.length, [])}
          {TOPIC_CHIPS.map((t) => chip(t.label, topics.includes(t.slug), toggleTopic(topics, t.slug)))}
        </section>
        <PlaceRows places={known} picked={places} onPick={(next) => choose({ places: next })} />
      </Sheet>
    </>
  );
}

function LivePicker() {
  const params = useSearchParams();
  return <Picker topics={asTopics(params.get("topic"))} places={asPlaces(params.get("place"))} />;
}

/** Topics and places together in one button, for the view where a story fills the screen. */
export function FilterPicker() {
  return (
    <Suspense fallback={<Picker topics={[]} places={[]} />}>
      <LivePicker />
    </Suspense>
  );
}
