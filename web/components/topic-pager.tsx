"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { asPlaces, asTopics, feedHref, toggleTopic, TOPIC_CHIPS } from "@/lib/present";
import { fetchCards, freshen, layOut, learnFrom, markLed, setHistory, useHistory, useReveal, type Extra } from "@/lib/seen";
import { play } from "@/lib/sound";
import type { Feed } from "@/lib/stories";
import type { StoryCategory } from "@/lib/taxonomy";
import { markListSeen } from "@/lib/visit";
import { NewStories } from "./new-stories";
import { PlacePicker } from "./place-picker";
import { isPulling, refreshNow, useRefresh } from "./pull-refresh";
import { SeenBreak } from "./seen-break";
import { FeedSkeleton, HeroCard, Notice, SmallCard } from "./story-bits";

const PAGE = 20;
const PEEK = 4; // cards drawn on the page that slides in
const SLIDE_MS = 360;
const EASE = `${SLIDE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
const TABS: { slug?: StoryCategory; label: string }[] = [{ slug: undefined, label: "All" }, ...TOPIC_CHIPS];

const queryOf = (topics: StoryCategory[], places: string[]) => feedHref({ topics, places }).slice(2);
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The page waiting beside the current one. `from` is the page it was made for, so it stops
 * counting the moment the topic changes. */
type Peek = { from: number; index: number; side: 1 | -1; top: number };

export function TopicPager({ query: firstQuery, feed: firstFeed }: { query: string; feed: Feed }) {
  const params = useSearchParams();
  const topics = asTopics(params.get("topic"));
  const places = asPlaces(params.get("place"));
  // Chosen topics stand first in the row, where they are easy to take off again. Swiping goes along
  // the row as it stands, so it leaves the order alone.
  const chosen = topics.join();
  const [swiped, setSwiped] = useState<string | null>(null);
  const [row, setRow] = useState({ chosen, front: topics });
  if (row.chosen !== chosen) setRow({ chosen, front: swiped === chosen ? row.front : topics });
  const isFront = (t: (typeof TABS)[number]) => t.slug !== undefined && row.front.includes(t.slug);
  const tabs = [TABS[0], ...TABS.filter(isFront), ...TABS.slice(1).filter((t) => !isFront(t))];
  const only = (i: number) => (tabs[i].slug ? [tabs[i].slug] : []);
  // With one topic, or all of them, the pages sit side by side and can be swiped. Several topics
  // together make one list with no neighbors.
  const index = topics.length > 1 ? -1 : tabs.findIndex((t) => t.slug === topics[0]);
  const several = index < 0;
  const query = queryOf(topics, places);

  const [feeds, setFeeds] = useState<Record<string, Feed>>({});
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [peek, setPeek] = useState<Peek | null>(null);
  const side = peek?.from === index ? peek : null;
  const feedOf = (q: string) => feeds[q] ?? (q === firstQuery ? firstFeed : undefined);
  const current = feedOf(query);

  const history = useHistory("discover");
  const [extra, setExtra] = useState<Extra>({});
  const [shown, setShown] = useState({ at: "", count: PAGE });
  const at = `${query} ${history?.version ?? 0}`;
  const list = current && layOut(current, extra, history, shown.at === at ? shown.count : PAGE);
  const missing = list?.missing.join(",") ?? "";
  const lead = history && list?.fresh[0]?.id;
  useReveal(history !== null);
  useEffect(() => {
    if (current) learnFrom(current);
  }, [current]);
  useEffect(() => {
    if (lead) markLed(lead);
  }, [lead, history]);
  const fill = async (ids: string) => {
    try {
      const got = await fetchCards(ids.split(",").map(Number));
      setExtra((x) => ({ ...x, ...got }));
      setFailed((f) => ({ ...f, [query]: false }));
    } catch {
      setFailed((f) => ({ ...f, [query]: true }));
    }
  };
  const fillNow = useEffectEvent(fill);
  useEffect(() => {
    if (missing) void Promise.resolve().then(() => fillNow(missing));
  }, [missing]);

  const frame = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const busy = useRef(false);
  const asked = useRef(new Set<string>());

  const load = async (q: string, again = false) => {
    if (asked.current.has(q) && !again) return;
    asked.current.add(q);
    try {
      const res = await fetch(`/api/stories?${q}&show=${PAGE}`);
      if (!res.ok) throw new Error(String(res.status));
      const feed = (await res.json()) as Feed;
      setFeeds((f) => ({ ...f, [q]: feed }));
      setFailed((f) => ({ ...f, [q]: false }));
    } catch {
      asked.current.delete(q);
      setFailed((f) => ({ ...f, [q]: true }));
    }
  };

  // This topic if it is missing, then its neighbors so a swipe has something to show.
  const prefetch = useEffectEvent(() => {
    const beside = several ? [] : [index + 1, index - 1].filter((i) => tabs[i]);
    for (const q of [query, ...beside.map((i) => queryOf(only(i), places))]) {
      if (q !== firstQuery) void Promise.resolve().then(() => load(q));
    }
  });
  useEffect(() => {
    markListSeen();
    prefetch();
  }, [query]);

  useRefresh(async () => {
    const got = await freshen("discover", `/api/stories?${query}&show=${PAGE}`, extra, PAGE);
    return () => {
      setFeeds((f) => ({ ...f, [query]: got.feed }));
      setExtra((x) => ({ ...x, ...got.extra }));
      setFailed((f) => ({ ...f, [query]: false }));
      setHistory("discover", got.history);
    };
  });

  /** Moves the pages and slides the yellow pill the same share of the way. */
  const paint = (from: number, to: number, share: number, slide: boolean) => {
    const bar = chips.current;
    if (several) {
      if (!bar || !pill.current || !strip.current || !frame.current) return;
      strip.current.style.transition = slide ? `transform ${EASE}` : "none";
      strip.current.style.transform = share ? `translate3d(${-share * frame.current.clientWidth}px,0,0)` : "";
      pill.current.style.width = "0";
      for (const c of bar.children) c.removeAttribute("data-near");
      return;
    }
    const a = bar?.children[from + 1] as HTMLElement | undefined;
    const b = bar?.children[to + 1] as HTMLElement | undefined;
    if (!bar || !a || !b || !pill.current || !strip.current || !frame.current) return;
    const mix = (x: number, y: number) => x + (y - x) * Math.abs(share);
    strip.current.style.transition = slide ? `transform ${EASE}` : "none";
    strip.current.style.transform = share ? `translate3d(${-share * frame.current.clientWidth}px,0,0)` : "";
    pill.current.style.transition = slide ? `transform ${EASE}, width ${EASE}` : "none";
    pill.current.style.transform = `translateX(${mix(a.offsetLeft, b.offsetLeft)}px)`;
    pill.current.style.width = `${mix(a.offsetWidth, b.offsetWidth)}px`;
    const near = Math.abs(share) > 0.5 ? b : a;
    for (const c of bar.children) c.toggleAttribute("data-near", c === near);
  };

  const centerChip = (i: number, behavior: ScrollBehavior) => {
    const bar = chips.current;
    const chip = bar?.children[i + 1] as HTMLElement | undefined;
    if (bar && chip) {
      bar.scrollTo({ left: chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2, behavior });
    }
  };

  /** Notes where the chips are, so that they can glide to their new places. */
  const spots = useRef<{ scroll: number; lefts: Map<Element, number> } | null>(null);
  const noteSpots = () => {
    const bar = chips.current;
    if (!bar) return;
    const lefts = new Map([...bar.querySelectorAll(".chip")].map((c) => [c, c.getBoundingClientRect().left]));
    spots.current = { scroll: bar.scrollLeft, lefts };
  };
  const glideChips = () => {
    const bar = chips.current;
    const before = spots.current;
    spots.current = null;
    if (!bar || !before) return;
    // The row stays where the reader scrolled it, so they can go on choosing from there.
    bar.scrollTo({ left: before.scroll, behavior: "instant" });
    if (calm()) return;
    const moves = [...before.lefts].flatMap(([chip, was]) => {
      const by = was - chip.getBoundingClientRect().left;
      if (Math.abs(by) < 1) return [];
      return chip.animate([{ transform: `translateX(${by}px)` }, { transform: "none" }], {
        duration: SLIDE_MS,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      }).finished;
    });
    if (!moves.length) return;
    const turn = String(Number(bar.dataset.moving ?? 0) + 1);
    bar.dataset.moving = turn;
    void Promise.allSettled(moves).then(() => {
      if (bar.dataset.moving === turn) delete bar.dataset.moving;
    });
  };

  // The new topic is in place: put the pages back in the middle, in the same frame.
  const settled = useRef<string | null>(null);
  const settle = useEffectEvent(() => {
    paint(index, index, 0, false);
    chips.current?.setAttribute("data-live", "");
    const first = settled.current === null;
    if (first) centerChip(several ? tabs.findIndex((t) => t.slug === topics[0]) : index, "instant");
    else if (settled.current !== query && frame.current) {
      const top = frame.current.getBoundingClientRect().top + window.scrollY - 68;
      if (window.scrollY > top) window.scrollTo({ top, behavior: "instant" });
    }
    glideChips();
    settled.current = query;
    busy.current = false;
  });
  useLayoutEffect(() => settle(), [index, query]);

  const rest = useEffectEvent(() => paint(index, index, 0, false));
  useEffect(() => {
    const again = () => rest();
    window.addEventListener("resize", again);
    void document.fonts.ready.then(again);
    return () => window.removeEventListener("resize", again);
  }, []);

  const go = (next: StoryCategory[]) =>
    window.history.replaceState(null, "", feedHref({ topics: next, places }));
  const show = (i: number) => go(only(i));

  const aim = (i: number, dir: 1 | -1) => {
    clearTimeout(tidy.current);
    const above = frame.current ? 68 - frame.current.getBoundingClientRect().top : 0;
    setPeek({ from: index, index: i, side: dir, top: Math.max(0, above) });
  };

  /** Drops the incoming page once it has had time to become the current one, or to slide away. */
  const tidy = useRef(0);
  const putAway = () => {
    clearTimeout(tidy.current);
    tidy.current = window.setTimeout(() => setPeek(null), SLIDE_MS * 2);
  };

  const slideTo = (i: number, dir: 1 | -1, tapped = false) => {
    busy.current = true;
    play("tick");
    const arrive = () => {
      setSwiped(tapped ? null : only(i).join());
      if (tapped) noteSpots();
      show(i);
    };
    if (!tapped) centerChip(i, calm() ? "instant" : "smooth");
    if (calm()) return arrive();
    paint(index, i, dir, true);
    setTimeout(arrive, SLIDE_MS);
    putAway();
  };

  /** Adds a topic or takes it off. Between single topics the page slides. */
  const tapChip = (tapped: number) => {
    if (busy.current) return;
    const { slug } = tabs[tapped];
    const next = slug ? toggleTopic(topics, slug) : [];
    if (several || next.length > 1) {
      play("tick");
      setSwiped(null);
      noteSpots();
      return go(next);
    }
    const i = next.length ? tapped : 0;
    if (i === index) return;
    const dir = i > index ? 1 : -1;
    busy.current = true;
    aim(i, dir);
    // Two frames: one to draw the incoming page, one to start moving.
    requestAnimationFrame(() => requestAnimationFrame(() => slideTo(i, dir, true)));
  };

  // Swiping. `drag` follows a finger or a trackpad; past a quarter of the page, or with a quick
  // flick, the page turns.
  const drag = useRef({ on: false, x: 0, y: 0, t: 0, dx: 0, speed: 0, dir: 0 });

  const follow = (dx: number, now: number) => {
    const d = drag.current;
    d.speed = d.t ? (dx - d.dx) / Math.max(1, now - d.t) : 0;
    d.t = now;
    d.dx = dx;
    const dir = dx < 0 ? 1 : -1;
    const next = !several && tabs[index + dir] ? index + dir : index;
    if (dir !== d.dir) {
      d.dir = dir;
      if (next !== index) aim(next, dir);
      else setPeek(null);
    }
    const share = -dx / (frame.current?.clientWidth || 1);
    const limited = Math.max(-1, Math.min(1, next === index ? share * 0.2 : share));
    paint(index, next, limited, false);
  };

  const release = () => {
    const { dx, speed, dir } = drag.current;
    drag.current = { ...drag.current, on: false, dx: 0, t: 0, dir: 0 };
    const width = frame.current?.clientWidth || 1;
    const next = index + dir;
    const along = Math.sign(speed) === Math.sign(dx);
    if (dir && !several && tabs[next] && (Math.abs(dx) > width / 4 || (along && Math.abs(speed) > 0.4))) {
      slideTo(next, dir as 1 | -1);
    } else {
      paint(index, index, 0, true);
      putAway();
    }
  };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || busy.current || !e.isPrimary) return;
    drag.current = { on: false, x: e.clientX, y: e.clientY, t: 0, dx: 0, speed: 0, dir: 0 };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (e.pointerType === "mouse" || busy.current || !e.isPrimary || isPulling()) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - d.y) * 1.2) return;
      d.on = true;
      d.x = e.clientX;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    follow(dx, e.timeStamp);
  };
  const onUp = () => {
    if (drag.current.on) release();
  };

  // Two fingers sideways on a trackpad. After a page turns, the rest of that push is ignored: it
  // can coast for a while, and only a real pause between events starts a new one.
  const wheel = useRef({ x: 0, spent: false, at: 0, timer: 0 });
  const onWheel = useEffectEvent((e: WheelEvent) => {
    const w = wheel.current;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (e.timeStamp - w.at > 250) w.spent = false;
    w.at = e.timeStamp;
    clearTimeout(w.timer);
    if (w.spent || busy.current) return;
    w.x -= e.deltaX;
    follow(w.x, e.timeStamp);
    const letGo = () => {
      w.x = 0;
      release();
    };
    if (Math.abs(w.x) > (frame.current?.clientWidth ?? 1) * 0.35) {
      w.spent = true;
      letGo();
    } else {
      w.timer = window.setTimeout(letGo, 110);
    }
  });
  useEffect(() => {
    const el = frame.current;
    const turn = (e: WheelEvent) => onWheel(e);
    el?.addEventListener("wheel", turn, { passive: false });
    return () => el?.removeEventListener("wheel", turn);
  }, []);

  const incoming = side ? queryOf(only(side.index), places) : "";
  const ahead = side ? feedOf(incoming) : undefined;
  const choose = (next: string[]) => window.history.replaceState(null, "", feedHref({ topics, places: next }));

  return (
    <div className="relative">
      <nav
        ref={chips}
        aria-label="Topics"
        data-several={several ? "" : undefined}
        className="sticky top-1.5 z-[5] -mt-[156px] mb-[104px] flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]"
      >
        <span ref={pill} aria-hidden="true" className="pill" />
        {tabs.map((t, i) => (
          <Link
            key={t.label}
            href={feedHref({ topics: t.slug ? toggleTopic(topics, t.slug) : [], places })}
            prefetch={false}
            className="chip"
            aria-current={several ? (t.slug && topics.includes(t.slug)) || undefined : i === index ? "page" : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              tapChip(i);
            }}
          >
            <span className="relative z-[2]">{t.label}</span>
          </Link>
        ))}
      </nav>
      <main
        ref={frame}
        className="min-h-[60dvh] touch-pan-y overflow-x-clip"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div ref={strip} className="relative">
          <div className="flex flex-col gap-4 px-4 pt-3 pb-6">
            <div className="flex items-center justify-between gap-2">
              <PlacePicker picked={places} onPick={choose} />
              {current && (
                <NewStories
                  key={`${query} ${current.newest}`}
                  query={query}
                  newest={current.newest}
                  onShow={refreshNow}
                />
              )}
            </div>
            <div className="sorted flex flex-col gap-4">
              <Cards
                feed={current}
                list={list}
                failed={failed[query]}
                filtered={query !== ""}
                onMore={() =>
                  setShown((s) => ({ at, count: (s.at === at ? s.count : PAGE) + PAGE }))
                }
                onRetry={() => void (missing ? fill(missing) : load(query, true))}
              />
            </div>
          </div>
          {side && (
            <div
              inert
              className="absolute w-full px-4 pt-[72px]"
              style={{ left: `${side.side * 100}%`, top: side.top }}
            >
              <div className="flex flex-col gap-4">
                <Cards
                  feed={ahead}
                  list={ahead && layOut(ahead, extra, history, PEEK)}
                  filtered={incoming !== ""}
                />
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Cards({
  feed,
  list,
  failed = false,
  filtered,
  onMore,
  onRetry,
}: {
  feed?: Feed;
  list?: ReturnType<typeof layOut>;
  failed?: boolean;
  filtered: boolean;
  onMore?: () => void;
  onRetry?: () => void;
}) {
  const problem = (
    <Notice title="We couldn't load these stories">
      <p className="text-sm leading-[1.45]">Check your connection, then try again.</p>
      <button type="button" onClick={onRetry} className="btn btn-sun">
        Try again
      </button>
    </Notice>
  );
  if (!feed || !list) return failed ? problem : <FeedSkeleton />;
  if (!feed.total) {
    return (
      <Notice title="Nothing here yet">
        <p className="text-sm leading-[1.45]">
          {filtered
            ? "No stories match this right now. New ones arrive through the day."
            : "New stories arrive through the day. Check back soon."}
        </p>
        {filtered && (
          <Link href="/" className="btn btn-ghost">
            Show all stories
          </Link>
        )}
      </Notice>
    );
  }
  const { fresh, old, reached, missing, more } = list;
  const { now } = feed;
  return (
    <>
      {fresh.map((s, i) =>
        i === 0 ? <HeroCard key={s.id} story={s} now={now} /> : <SmallCard key={s.id} story={s} now={now} />,
      )}
      {reached && <SeenBreak all={!fresh.length} filtered={filtered} />}
      {old.map((s) => (
        <SmallCard key={s.id} story={s} now={now} />
      ))}
      {missing.length > 0 ? (
        failed ? (
          problem
        ) : (
          <FeedSkeleton />
        )
      ) : more ? (
        <button type="button" onClick={onMore} className="btn btn-ghost self-center">
          Show more stories
        </button>
      ) : (
        <p className="py-2 text-center text-sm text-muted">That&apos;s every story for now.</p>
      )}
    </>
  );
}
