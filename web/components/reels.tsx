"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { isLiving } from "@/lib/living";
import { asPlaces, asSort, asTopics, feedHref, isCompleted, outletName, timeAgo } from "@/lib/present";
import { fetchCards, freshen, layOut, learnFrom, markLed, setHistory, useHistory, useReveal, useSeen, type Extra } from "@/lib/seen";
import type { Card, Feed } from "@/lib/stories";
import { markListSeen } from "@/lib/visit";
import { Art } from "./art";
import { LivingArt } from "./living";
import { useRefresh } from "./pull-refresh";
import { ShareButton } from "./share-button";
import { FollowCount } from "./follow-count";
import { StandingTag, StoryAction } from "./story-action";
import { Meta } from "./story-bits";

const MORE = 12;

function Reel({ story, now, lead }: { story: Card; now: number; lead: boolean }) {
  const seen = useSeen(story.id);
  return (
    <article ref={seen} className="reel">
      <div className="relative min-h-0 flex-[1.25] overflow-hidden">
        {/* The same link as "Read story" below, so screen readers and the keyboard skip it. */}
        <Link href={`/story/${story.id}`} tabIndex={-1} aria-hidden="true" className="reel-picture block h-full">
          {isLiving(story.picture) ? (
            <LivingArt name={story.picture} className="reel-art h-full" />
          ) : (
            <Art name={story.picture} className="reel-art h-full" eager={lead} />
          )}
        </Link>
        <svg viewBox="0 0 360 40" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-px z-[1] h-10 w-full">
          <path d="M0 18Q70-4 160 14T360 8V40H0Z" fill="var(--go)" opacity="0.55" />
          <path d="M0 28Q90 4 190 24T360 16V40H0Z" fill="var(--bg)" />
        </svg>
        <div className="absolute top-[70px] right-4 z-[2] tablet:top-[92px] tablet:right-7">
          <ShareButton title={story.title} path={`/story/${story.id}`} />
        </div>
      </div>
      <div className="reel-words relative flex flex-none flex-col gap-2.5 px-5 pt-1 pb-5 tablet:gap-4 tablet:px-10 tablet:pb-10">
        {/* The words open the story too, all but the buttons. */}
        <Link href={`/story/${story.id}`} tabIndex={-1} aria-hidden="true" className="reel-open absolute inset-0" />
        <Meta story={story} short extra={timeAgo(story.at, now, true)} />
        <h2 className="line-clamp-4 text-[27px] leading-[1.15] [overflow-wrap:anywhere] tablet:text-[36px]">{story.title}</h2>
        {story.text && <p className="line-clamp-4 text-[15px] leading-[1.45] text-muted tablet:text-lg">{story.text}</p>}
        <p className="text-[13px] text-muted">
          {outletName(story.outlet)}
          {story.sources > 1 && ` and ${story.sources - 1} more`}
        </p>
        <FollowCount id={story.id} known={story.followers} otherwise={<StandingTag story={story} following={story.followers} />} className="text-[13px] text-muted" />
        <div className="flex gap-2.5 pt-1">
          {/* Keep's long label leaves no room for Read story beside it. */}
          <StoryAction story={story} lead={!isCompleted(story)} large />
          <Link href={`/story/${story.id}`} aria-label={`Read story: ${story.title}`} className="btn btn-ghost relative z-[1] min-h-[50px]">
            Read story
          </Link>
        </div>
      </div>
    </article>
  );
}

/** A full page between stories, with the same height as one. */
function Pause({ title, line, children }: { title: string; line: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex h-full max-w-[640px] snap-start snap-always flex-col items-center justify-center gap-4 px-6 text-center">
      <Art alt="" name="forest" className="art-thumb h-[180px] w-full" />
      <h2 className="text-[27px] leading-[1.15]">{title}</h2>
      <p className="text-base text-muted">{line}</p>
      {children}
    </div>
  );
}

/** Reads the filters from the address. It sits apart because pages made ahead of time don't know
 * their address: this way only this part waits for it, and the first stories are ready at once. */
function Filters({ onRead }: { onRead: (query: string) => void }) {
  const params = useSearchParams();
  const query = feedHref({ topics: asTopics(params.get("topic")), places: asPlaces(params.get("place")), sort: asSort(params.get("sort")) }).slice(2);
  useLayoutEffect(() => onRead(query), [query, onRead]);
  return null;
}

const NOTHING: Feed = { cards: [], order: [], traits: {}, total: 0, now: 0 };

export function Reels({ first }: { first: Feed }) {
  const [read, setRead] = useState<string | null>(null); // null until the address is known
  const query = read ?? "";
  const [feeds, setFeeds] = useState<Record<string, Feed>>({ "": first });
  const feed = feeds[query] ?? NOTHING;
  const loading = !feeds[query];
  const [extra, setExtra] = useState<Extra>({});
  const [shown, setShown] = useState({ at: "", count: MORE });
  const [tries, setTries] = useState(0);
  const history = useHistory("reels");
  const at = `${query} ${history?.version ?? 0}`;
  const box = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const list = layOut(feed, extra, history, shown.at === at ? shown.count : MORE);
  const { fresh, old, reached, more } = list;
  const { now, total } = feed;
  const missing = list.missing.join(",");
  const ready = history !== null && read !== null;
  const lead = ready && !feed.sort && fresh[0]?.id;

  useEffect(markListSeen, []);
  useEffect(() => learnFrom(feed), [feed]);
  useReveal(ready);
  useEffect(() => {
    if (lead) markLed(lead);
  }, [lead, history]);

  useEffect(() => {
    if (!loading) return;
    let timer = 0;
    let left = false;
    fetch(`/api/stories?${query}&show=${MORE}`)
      .then((res) => (res.ok ? (res.json() as Promise<Feed>) : Promise.reject(new Error(String(res.status)))))
      .then(
        (got) => setFeeds((f) => ({ ...f, [query]: got })),
        () => {
          if (!left) timer = window.setTimeout(() => setTries((n) => n + 1), 5000);
        },
      );
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [loading, query, tries]);

  useEffect(() => {
    if (!missing) return;
    let timer = 0;
    fetchCards(missing.split(",").map(Number)).then(
      (got) => setExtra((x) => ({ ...x, ...got })),
      // Offline: try again in a while.
      () => (timer = window.setTimeout(() => setTries((n) => n + 1), 5000)),
    );
    return () => clearTimeout(timer);
  }, [missing, tries]);

  useRefresh(async () => {
    const got = await freshen("reels", `/api/stories?${query}&show=${MORE}`, extra, MORE);
    return () => {
      setFeeds((f) => ({ ...f, [query]: got.feed }));
      setExtra((x) => ({ ...x, ...got.extra }));
      setHistory("reels", got.history);
    };
  });

  // New stories go in above the last page. Left alone, the browser would hold on to the page it
  // was showing and carry the reader past them, so the place is put back by hand.
  const place = useRef(0);
  const placeIn = useRef(query);
  const drawn = `${fresh.map((s) => s.id).join()}|${reached}|${old.map((s) => s.id).join()}`;
  useLayoutEffect(() => {
    if (placeIn.current !== query) place.current = 0; // other filters start at their first story
    placeIn.current = query;
    if (box.current) box.current.scrollTop = place.current;
  }, [drawn, missing, query]);

  // Show the next few while the reader is still two stories away from the end.
  const waiting = loading || missing !== "";
  useEffect(() => {
    if (!end.current || !more || waiting) return;
    const watch = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setShown((s) => ({ at, count: (s.at === at ? s.count : MORE) + MORE }));
      },
      { root: box.current, rootMargin: "0px 0px 200% 0px" },
    );
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [more, waiting, at, shown]);

  return (
    <div
      ref={box}
      data-scroll=""
      onScroll={(e) => {
        place.current = e.currentTarget.scrollTop;
      }}
      role="region"
      aria-label="Stories"
      tabIndex={0}
      className="sorted h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [overflow-anchor:none] [scrollbar-width:none]"
    >
      <Suspense fallback={null}>
        <Filters onRead={setRead} />
      </Suspense>
      {fresh.map((s, i) => (
        <Reel key={s.id} story={s} now={now} lead={i === 0} />
      ))}
      {reached && (
        <Pause
          title={query ? "You've seen every story here" : "You've seen all the stories for today"}
          line="New ones arrive through the day. Keep scrolling for older stories you've already seen."
        />
      )}
      {old.map((s) => (
        <Reel key={s.id} story={s} now={now} lead={false} />
      ))}
      <div ref={end} className="h-full snap-start snap-always">
        {waiting || more ? (
          <p role="status" className="flex h-full items-center justify-center text-muted">
            Loading more stories
          </p>
        ) : (
          <Pause
            title={!total ? "Nothing here yet" : old.length ? "That's every story" : "You're all caught up"}
            line={query && !total ? "No stories match this right now. New ones arrive through the day." : "New stories arrive through the day."}
          >
            {query ? (
              <button type="button" onClick={() => window.history.replaceState(null, "", "/reels")} className="btn btn-ghost">
                Show all stories
              </button>
            ) : (
              <Link href="/following" className="btn btn-ghost">
                See your stories
              </Link>
            )}
          </Pause>
        )}
      </div>
    </div>
  );
}
