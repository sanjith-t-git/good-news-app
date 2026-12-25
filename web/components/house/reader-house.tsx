"use client";

import { useEffect, useState } from "react";
import type { Thing } from "@/lib/house";
import { SAMPLE, SAMPLE_TODAY } from "@/lib/house-sample";
import { HOUSE_SAMPLE } from "@/lib/house-open";
import { localDay, useKeeps, type Kept } from "@/lib/keeps";
import type { Card } from "@/lib/stories";
import { House } from "./house";

const NOTHING: Thing[] = [];

/** The stories a reader kept, as keepsakes on the day they were kept. Kept stories the site no
 * longer has are left out. */
async function thingsOf(keeps: Kept[]): Promise<Thing[]> {
  const ids = keeps.slice(0, 200).map((k) => k.id);
  const res = await fetch(`/api/stories?ids=${ids.join(",")}`);
  if (!res.ok) throw new Error(`Stories answered ${res.status}`);
  const { cards } = (await res.json()) as { cards: Card[] };
  const byId = new Map(cards.map((c) => [c.id, c]));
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

  useEffect(() => {
    if (!keeps?.length || key === undefined) return;
    let live = true;
    thingsOf(keeps)
      .then((things) => live && setLoaded({ key, things }))
      .catch(() => live && setLoaded({ key, things: [], failed: true }));
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- key stands for keeps

  if (keeps === null) return <div className="house" />;
  if (!keeps.length) {
    if (HOUSE_SAMPLE) return <House things={SAMPLE} today={SAMPLE_TODAY} />;
    return <House things={NOTHING} today={localDay()} hint="Stories you keep go on a shelf here" />;
  }
  if (!loaded || loaded.key !== key) return <div className="house" />;
  return <House things={loaded.things} today={localDay()} failed={loaded.failed ? "Your stories couldn't load. Try again soon." : undefined} />;
}
