"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAccount } from "@/lib/account";
import { dropFollow, putBackFollow, useFollows } from "@/lib/follows";
import { HOUSE_OPEN } from "@/lib/house-open";
import { isCompleted, isOver, timeAgo } from "@/lib/present";
import { followFeedback } from "@/lib/sound";
import type { Card } from "@/lib/stories";
import { Art } from "./art";
import { BellButton } from "./notify";
import { FollowButton } from "./follow-button";
import { KeepButton } from "./story-action";
import { FeedSkeleton, Meta, Notice, Track } from "./story-bits";

type Loaded = { cards: Card[]; now: number; asked: string };

const UNDO_MS = 6000;
type Gone = { id: number; at: number };

type Spot = { top: number; left: number };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Only opacity and transform move here. A phone can do both without laying the page out again
// for every frame, which changing a card's height would need.

/** Lets the pressed button go in, then fades the card out. */
async function fadeOut(card: HTMLElement | undefined) {
  if (!card || calm()) return;
  await card
    .animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.96)" }], {
      id: "leave",
      duration: 180,
      delay: 120,
      easing: "ease-in",
      fill: "forwards",
    })
    .finished.catch(() => {});
}

/** Starts everything from where it was, and lets it glide to where it is now. */
function glide(list: HTMLElement, before: Map<Element, Spot>) {
  if (calm()) return;
  const items = [...list.children].filter((el) => el.getAttribute("role") !== "status");
  for (const el of items) for (const a of el.getAnimations()) if (a.id === "glide") a.cancel();
  const now = items.map((el) => el.getBoundingClientRect());
  items.forEach((el, i) => {
    const { top, left, height } = now[i]!;
    const was = before.get(el);
    if (Math.min(top, was?.top ?? top) > innerHeight || Math.max(top, was?.top ?? top) + height < 0) return;
    if (was === undefined) {
      el.animate([{ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "none" }], {
        id: "glide",
        duration: 260,
        delay: 80,
        easing: "ease-out",
        fill: "backwards",
      });
    } else if (Math.abs(was.top - top) + Math.abs(was.left - left) > 0.5) {
      el.animate([{ transform: `translate(${was.left - left}px, ${was.top - top}px)` }, { transform: "none" }], {
        id: "glide",
        duration: 360,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    }
  });
}

/** Says where the list is kept. */
function Saved() {
  const { state } = useAccount();
  if (state === "in") return <p className="feed-whole text-[13px] text-muted">Saved in your account.</p>;
  return (
    <p className="feed-whole text-[13px] text-muted">
      Saved on this device only.{" "}
      {state === "out" && (
        <Link href="/account" className="font-semibold text-ink underline underline-offset-2">
          Keep them on every device
        </Link>
      )}
    </p>
  );
}

export function FollowingList() {
  const follows = useFollows();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [gone, setGone] = useState<Gone | null>(null);
  const cardsOf = useRef(new Map<number, HTMLElement>());
  const leaving = useRef(new Set<number>());
  const key = follows?.join(",") ?? "";

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/stories?ids=${key}`);
      if (!res.ok) throw new Error(String(res.status));
      setLoaded({ ...((await res.json()) as Omit<Loaded, "asked">), asked: key });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [key]);

  // Unfollowing and undoing need no new data, so this only runs for stories not asked for yet.
  const asked = loaded?.asked.split(",") ?? [];
  const wanted = follows?.some((id) => !asked.includes(String(id))) ?? false;
  useEffect(() => {
    if (wanted) void Promise.resolve().then(load);
  }, [wanted, load]);

  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setGone(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [gone]);
  // Leaving the page takes the undo with it.
  useEffect(() => () => setGone(null), []);

  // Where everything was just before the list changed.
  const before = useRef<{ list: HTMLElement; spots: Map<Element, Spot> } | null>(null);
  const remember = (list: HTMLElement | null | undefined) => {
    if (!list) return;
    before.current = { list, spots: new Map([...list.children].map((el) => [el, el.getBoundingClientRect()])) };
  };
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (was) glide(was.list, was.spots);
  }, [key]);

  const unfollow = async (id: number) => {
    if (leaving.current.has(id)) return;
    leaving.current.add(id);
    followFeedback(false);
    const card = cardsOf.current.get(id);
    await fadeOut(card);
    remember(card?.parentElement);
    leaving.current.delete(id);
    setGone({ id, at: dropFollow(id) });
  };

  const undo = (
    <div role="status" className="toast z-[9]">
      {gone && (
        <div key={gone.id} className="undo pointer-events-auto flex items-center justify-between gap-3 rounded-[14px] border-[1.5px] border-[#8fa598] bg-head py-1.5 pr-1.5 pl-4 text-head-ink">
          <p className="text-[15px]">Story unfollowed</p>
          <button
            type="button"
            className="btn btn-sun"
            onClick={(e) => {
              remember(e.currentTarget.closest("main"));
              putBackFollow(gone.id, gone.at);
              setGone(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );

  if (follows?.length === 0) {
    return (
      <>
        <Notice title="You aren't following any stories yet">
          <p className="text-sm leading-[1.45]">Tap Follow on a story and it will wait for you here.</p>
          <Link href="/" className="btn btn-sun">
            Find a story
          </Link>
        </Notice>
        {undo}
      </>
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
  const found = follows.flatMap((id) => byId.get(id) ?? []);
  // What can still move comes first. Within both halves the newest follow is on top.
  const shown = [...found.filter((s) => !isOver(s)), ...found.filter(isOver)];
  return (
    <>
      {shown.map((s) => (
        <article
          key={s.id}
          ref={(el) => {
            if (el) cardsOf.current.set(s.id, el);
            else cardsOf.current.delete(s.id);
          }}
          className="card relative flex flex-col gap-[13px] p-3.5 tablet:justify-between tablet:p-[18px]"
        >
          <div className="flex gap-[13px]">
            <Art name={s.picture} className="art-thumb size-[84px] flex-none" />
            <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
              <h2 className="text-[17px] leading-[1.25] [overflow-wrap:anywhere]">
                <Link href={`/story/${s.id}`} className="after:absolute after:inset-0">
                  {s.title}
                </Link>
              </h2>
              <Meta story={s} short extra={timeAgo(s.last_update_at, loaded.now)} />
            </div>
          </div>
          <Track status={s.status} complete={s.complete} />
          <div className="flex items-center justify-end gap-2.5">
            {HOUSE_OPEN && (isCompleted(s) || s.status === "resolved") && (
              <span className="mr-auto">
                <KeepButton id={s.id} title={s.title} />
              </span>
            )}
            {!isOver(s) && <BellButton id={s.id} title={s.title} />}
            <FollowButton id={s.id} title={s.title} onUnfollow={() => void unfollow(s.id)} />
          </div>
        </article>
      ))}
      {shown.length < follows.length && (
        <p className="feed-whole text-sm text-muted">Some stories you followed are no longer here.</p>
      )}
      <Saved />
      {undo}
    </>
  );
}
