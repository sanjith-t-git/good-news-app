"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { outletName, pictureFor, timeAgo } from "@/lib/present";
import type { Card, Feed } from "@/lib/stories";
import { markListSeen } from "@/lib/visit";
import { Art } from "./art";
import { FollowButton } from "./follow-button";
import { ShareButton } from "./share-button";
import { Meta } from "./story-bits";

const MORE = 12;

function Reel({ story, now, lead }: { story: Card; now: number; lead: boolean }) {
  return (
    <article className="reel">
      <div className="relative min-h-0 flex-[1.25] overflow-hidden">
        {/* The same link as "Read story" below, so screen readers and the keyboard skip it. */}
        <Link href={`/story/${story.id}`} tabIndex={-1} aria-hidden="true" className="reel-picture block h-full">
          <Art name={pictureFor(story)} className="reel-art h-full" eager={lead} />
        </Link>
        <svg viewBox="0 0 360 40" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-px z-[1] h-10 w-full">
          <path d="M0 18Q70-4 160 14T360 8V40H0Z" fill="var(--go)" opacity="0.55" />
          <path d="M0 28Q90 4 190 24T360 16V40H0Z" fill="var(--bg)" />
        </svg>
        <div className="absolute top-4 right-4 z-[2]">
          <ShareButton title={story.title} path={`/story/${story.id}`} />
        </div>
      </div>
      <div className="reel-words flex flex-none flex-col gap-2.5 px-5 pt-1 pb-5">
        <Meta story={story} short extra={timeAgo(story.last_update_at, now)} />
        <h2 className="line-clamp-4 text-[27px] leading-[1.15] [overflow-wrap:anywhere]">{story.title}</h2>
        {story.text && <p className="line-clamp-4 text-[15px] leading-[1.45] text-muted">{story.text}</p>}
        <p className="text-[13px] text-muted">
          {outletName(story.outlet)}
          {story.sources > 1 && ` and ${story.sources - 1} more`}
        </p>
        <div className="flex gap-2.5 pt-1">
          <FollowButton id={story.id} title={story.title} kind="sun" large />
          <Link href={`/story/${story.id}`} aria-label={`Read: ${story.title}`} className="btn btn-ghost min-h-[50px]">
            Read story
          </Link>
        </div>
      </div>
    </article>
  );
}

export function Reels({ first }: { first: Feed }) {
  const [feed, setFeed] = useState(first);
  const end = useRef<HTMLDivElement>(null);
  const loading = useRef(false);
  const { cards, total, now } = feed;

  useEffect(markListSeen, []);

  // Fetch the next few while the reader is still two stories away from the end.
  useEffect(() => {
    if (!end.current || cards.length >= total) return;
    const watch = new IntersectionObserver(
      async ([e]) => {
        if (!e.isIntersecting || loading.current) return;
        loading.current = true;
        try {
          const res = await fetch(`/api/stories?show=${Math.min(cards.length + MORE, 300)}`);
          if (res.ok) {
            const next = (await res.json()) as Feed;
            // Keep the order already on screen: only add stories that aren't there yet.
            setFeed((f) => {
              const have = new Set(f.cards.map((c) => c.id));
              const added = next.cards.filter((c) => !have.has(c.id));
              const all = [...f.cards, ...added];
              return { ...next, cards: all, total: added.length ? Math.max(next.total, all.length) : all.length };
            });
          }
        } catch {
          // Offline: scrolling back and down tries again.
        } finally {
          loading.current = false;
        }
      },
      { root: end.current.parentElement, rootMargin: "0px 0px 200% 0px" },
    );
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [cards.length, total]);

  return (
    <div
      role="region"
      aria-label="Stories"
      tabIndex={0}
      className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]"
    >
      {cards.map((s, i) => (
        <Reel key={s.id} story={s} now={now} lead={i === 0} />
      ))}
      <div ref={end} className="flex h-full snap-start snap-always flex-col items-center justify-center gap-4 px-6 text-center">
        <Art name="forest" className="art-thumb h-[180px] w-full" />
        <h2 className="text-[27px] leading-[1.15]">{total ? "You're all caught up" : "Nothing here yet"}</h2>
        <p className="text-base text-muted">New stories arrive through the day.</p>
        <Link href="/following" className="btn btn-ghost">
          See your stories
        </Link>
      </div>
    </div>
  );
}
