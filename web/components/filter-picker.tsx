"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useRef } from "react";
import { asPlaces, asSort, asTopics, feedHref, SORTS, toggleTopic, TOPIC_CHIPS, topicLabel, type Picks } from "@/lib/present";
import { play } from "@/lib/sound";
import { Icon } from "./icons";
import { nameOfPlace, PlaceRows, SheetFoot, usePlaces } from "./place-picker";
import { closeSheet, Sheet } from "./sheet";
import { SortRows } from "./sort-picker";
import type { View } from "./view-switch";

type Where = { /** The view the picks are for. */ at?: View };

function Picker({ topics, places, sort, at = "/reels" }: Picks & Where) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [known, findPlaces] = usePlaces();
  const subjects = topics.map((t) => topicLabel(t, true) ?? topicLabel(t)!);
  const names = places.map(nameOfPlace);
  const count = subjects.length + names.length;
  const on = count > 0 || sort !== undefined;
  const order = SORTS.find((s) => s.slug === sort)!.label;
  // Between the logo and the other buttons there is room for one short name, or a number.
  const brief = count > 1 ? `${count} filters` : (subjects[0] ?? names[0] ?? (sort ? order : "Filters"));
  const chosen = [subjects.join(", "), names.join(", "), sort && order].filter(Boolean).join(" · ") || "All stories";

  const choose = (next: Partial<Picks>) => {
    const href = feedHref({ topics, places, sort, ...next }, at);
    if (href === feedHref({ topics, places, sort }, at)) return;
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
        aria-label={count > 1 ? `${brief}: ${chosen}` : `Filters: ${chosen}`}
        onClick={() => {
          sheet.current?.showModal();
          void findPlaces();
        }}
        className={`flex h-[46px] min-w-0 items-center gap-1.5 rounded-full px-3 text-sm ${on ? "bg-sun font-semibold text-on-sun" : "bg-head font-medium text-head-ink"}`}
        style={{ border: on ? "var(--sun-border)" : "var(--chip-border)" }}
      >
        <Icon name="filter" size={18} weight={2} />
        <span className="truncate">{brief}</span>
      </button>
      <Sheet
        sheet={sheet}
        id="filters-title"
        title="Which stories?"
        foot={
          <SheetFoot
            onClear={on ? () => choose({ topics: [], places: [], sort: undefined }) : undefined}
            onDone={() => closeSheet(sheet.current)}
          />
        }
      >
        <section aria-label="Topics" className="flex flex-wrap gap-2 px-1 pt-1 pb-4">
          {chip("All", !topics.length, [])}
          {TOPIC_CHIPS.map((t) => chip(t.label, topics.includes(t.slug), toggleTopic(topics, t.slug)))}
        </section>
        <section aria-label="Order" className="border-t-[1.5px] border-line py-1">
          <SortRows picked={sort} onPick={(next) => choose({ sort: next })} />
        </section>
        <PlaceRows places={known} picked={places} onPick={(next) => choose({ places: next })} />
      </Sheet>
    </>
  );
}

function LivePicker(where: Where) {
  const params = useSearchParams();
  return <Picker topics={asTopics(params.get("topic"))} places={asPlaces(params.get("place"))} sort={asSort(params.get("sort"))} {...where} />;
}

/** Topics and places together in one button, for the views without a row of topics. */
export function FilterPicker(where: Where) {
  return (
    <Suspense fallback={<Picker topics={[]} places={[]} {...where} />}>
      <LivePicker {...where} />
    </Suspense>
  );
}
