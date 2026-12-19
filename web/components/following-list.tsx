"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useFollows } from "@/lib/follows";
import { pictureFor, timeAgo } from "@/lib/present";
import type { Card } from "@/lib/stories";
import { Art } from "./art";
import { FollowButton } from "./follow-button";
import { FeedSkeleton, Meta, Notice, Track } from "./story-bits";

type Loaded = { cards: Card[]; now: number };

export function FollowingList() {
  const follows = useFollows();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const missing = follows?.some((id) => !loaded?.cards.some((s) => s.id === id)) ?? false;
  const key = follows?.join(",") ?? "";

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/stories?ids=${key}`);
      if (!res.ok) throw new Error(String(res.status));
      setLoaded((await res.json()) as Loaded);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [key]);

  const asked = loaded !== null;
  useEffect(() => {
    // Unfollowing needs no new data, so this only runs for the first list or an added story.
    if (key && missing && !asked) void Promise.resolve().then(load);
  }, [key, missing, asked, load]);

  if (follows?.length === 0) {
    return (
      <Notice title="You aren't following any stories yet">
        <p className="text-sm leading-[1.45]">Tap Follow on a story and it will wait for you here.</p>
        <Link href="/" className="btn btn-sun">
          Find a story
        </Link>
      </Notice>
    );
  }
  if (failed) {
    return (
      <Notice title="We couldn't load your stories">
        <p className="text-sm leading-[1.45]">They&apos;re still saved. Check your connection, then try again.</p>
        <button type="button" onClick={load} className="btn btn-sun">
          Try again
        </button>
      </Notice>
    );
  }
  if (!follows || !loaded) return <FeedSkeleton />;

  const byId = new Map(loaded.cards.map((s) => [s.id, s]));
  const shown = follows.flatMap((id) => byId.get(id) ?? []);
  return (
    <>
      {shown.map((s) => (
        <article key={s.id} className="card relative flex flex-col gap-[13px] p-3.5">
          <div className="flex gap-[13px]">
            <Art name={pictureFor(s)} className="art-thumb size-[84px] flex-none" />
            <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
              <h2 className="text-[17px] leading-[1.25] [overflow-wrap:anywhere]">
                <Link href={`/story/${s.id}`} className="after:absolute after:inset-0">
                  {s.title}
                </Link>
              </h2>
              <Meta story={s} short extra={timeAgo(s.last_update_at, loaded.now)} />
            </div>
          </div>
          <Track status={s.status} />
          <div className="flex justify-end">
            <FollowButton id={s.id} title={s.title} kind="ghost" />
          </div>
        </article>
      ))}
      {shown.length < follows.length && (
        <p className="text-sm text-muted">Some stories you followed are no longer here.</p>
      )}
      <p className="text-[13px] text-muted">Saved on this device only.</p>
    </>
  );
}
