"use client";

import { useEffect, useMemo, useState } from "react";
import type { Thing } from "@/lib/house";
import { SAMPLE, SAMPLE_TODAY } from "@/lib/house-sample";
import { HOUSE_SAMPLE } from "@/lib/house-open";
import { localDay, toggleKeep, useKeeps, type Kept } from "@/lib/keeps";
import type { Card } from "@/lib/stories";
import { House } from "./house";

const NOTHING: Thing[] = [];

/** The stories a reader kept, as keepsakes on the day they were kept. Kept stories the site no
 * longer has are left out. */
async function thingsOf(keeps: Kept[]): Promise<Thing[]> {
  const ids = keeps.map((k) => k.id);
  // The site answers for 200 at a time, and the years before this one count too.
  const parts = Array.from({ length: Math.ceil(ids.length / 200) }, (_, i) => ids.slice(i * 200, (i + 1) * 200));
  const answers = await Promise.all(
    parts.map(async (part) => {
      const res = await fetch(`/api/stories?ids=${part.join(",")}`);
      if (!res.ok) throw new Error(`Stories answered ${res.status}`);
      return ((await res.json()) as { cards: Card[] }).cards;
    }),
  );
  const byId = new Map(answers.flat().map((c) => [c.id, c]));
  return keeps.flatMap((k) => {
    const c = byId.get(k.id);
    return c
      ? [{ story: c.id, title: c.title, country: c.country, picture: c.picture, kind: "keepsake" as const, day: k.day }]
      : [];
  });
}

/** The reader's own house: one quiet room until they keep a story. */
export function ReaderHouse() {
  const keeps = useKeeps();
  const key = keeps?.map((k) => `${k.id}:${k.day}`).join(",");
  const [loaded, setLoaded] = useState<{ key: string; things: Thing[]; failed?: boolean } | null>(null);
  // Taking a story out needs no new data, so the room stays as it is around it.
  const known = loaded?.key.split(",");
  const fewer = !!loaded && !loaded.failed && !!keeps?.every((k) => known!.includes(`${k.id}:${k.day}`));
  const things = useMemo(() => {
    if (!loaded || !keeps) return NOTHING;
    const ids = new Set(keeps.map((k) => k.id));
    return loaded.things.filter((t) => ids.has(t.story));
  }, [loaded, key]); // eslint-disable-line react-hooks/exhaustive-deps -- key stands for keeps

  useEffect(() => {
    if (!keeps?.length || key === undefined || fewer) return;
    let live = true;
    thingsOf(keeps)
      .then((things) => live && setLoaded({ key, things }))
      .catch(() => live && setLoaded({ key, things: [], failed: true }));
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- key stands for keeps

  // A month that was just emptied keeps its room until the next visit, or the reader would lose the floor under them.
  const since = loaded?.things.map((t) => t.day).sort()[0];

  if (keeps === null) return <div className="house" />;
  if (!keeps.length) {
    if (HOUSE_SAMPLE && !loaded) return <House things={SAMPLE} today={SAMPLE_TODAY} />;
    return <House things={NOTHING} today={localDay()} since={since} hint="Stories you keep go on a shelf here" />;
  }
  if (!loaded || (loaded.key !== key && !fewer)) return <div className="house" />;
  return (
    <House
      things={things}
      today={localDay()}
      since={since}
      failed={loaded.failed ? "Your stories couldn't load. Try again soon." : undefined}
      onRemove={toggleKeep}
    />
  );
}
