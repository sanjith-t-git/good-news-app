"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  startTransition,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { flushSync } from "react-dom";
import { pickBeside, startBeside } from "@/lib/beside";
import { lookNow } from "@/lib/layout";
import { asPlaces, asSort, asTopics, feedHref, STORIES_AT_ONCE, toggleTopic, TOPIC_CHIPS, type Picks, type Sort } from "@/lib/present";
import { fetchCards, freshen, layOut, learnFrom, markLed, setHistory, useHistory, useReveal, type Extra } from "@/lib/seen";
import { play } from "@/lib/sound";
import type { Feed } from "@/lib/stories";
import type { StoryCategory } from "@/lib/taxonomy";
import { markListSeen } from "@/lib/visit";
import { nextStep, PAUSE_MS, type Push } from "@/lib/wheel";
import { Icon } from "./icons";
import { NewStories } from "./new-stories";
import { PlacePicker } from "./place-picker";
import { isPulling, refreshNow, useRefresh } from "./pull-refresh";
import { Acorn } from "./acorn";
import { SeenBreak } from "./seen-break";
import { SmallPrint } from "./small-print";
import { SortPicker } from "./sort-picker";
import { FeedSkeleton, HeroCard, Notice, SmallCard } from "./story-bits";

const PAGE = STORIES_AT_ONCE;
const PEEK = 4; // cards drawn on the page that slides in
const SLIDE_MS = 360;
const FAR = 200; // pixels a trackpad pushes before the page turns
const CATCH_MS = 220; // the rest of the way, when the next swipe comes before a page has arrived
const REST_MS = 260; // without a swipe for this long, a page gets the rest of its cards
const GLIDE_MS = 620; // chips on their way to a new place in the row
const GLIDE = "cubic-bezier(0.45, 0.05, 0.2, 1)";
const EASE = `${SLIDE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
const TABS: { slug?: StoryCategory; label: string }[] = [{ slug: undefined, label: "All" }, ...TOPIC_CHIPS];

const queryOf = (topics: StoryCategory[], places: string[], sort?: Sort) => feedHref({ topics, places, sort }).slice(2);
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The page waiting beside the current one. `from` is the page it was made for, so it stops
 * counting the moment the topic changes. */
type Peek = { from: number; index: number; side: 1 | -1; top: number };

export function TopicPager({ query: firstQuery, feed: firstFeed }: { query: string; feed: Feed }) {
  const params = useSearchParams();
  const address = params.toString();
  // A swiped page counts at once. The address follows a moment later, too late for quick swipes.
  const [turned, setTurned] = useState<{ address: string; topics: StoryCategory[] } | null>(null);
  if (turned && turned.address !== address) setTurned(null);
  const topics = turned?.address === address ? turned.topics : asTopics(params.get("topic"));
  const places = asPlaces(params.get("place"));
  const sort = asSort(params.get("sort"));
  // Chosen topics stand first in the row, where they are easy to take off again, in the order they were
  // chosen: a new one goes behind the others, so that none of them has to make way. Swiping goes along
  // the row as it stands, so it leaves the order alone.
  const chosen = topics.join();
  const [swiped, setSwiped] = useState<string | null>(null);
  const [row, setRow] = useState(() => ({
    chosen: topics,
    front: TABS.flatMap((t) => (t.slug && topics.includes(t.slug) ? [t.slug] : [])),
  }));
  if (row.chosen.join() !== chosen) {
    const had = [...row.front, ...row.chosen]; // after a swipe the chosen one may stand further back
    const front = [...new Set([...had, ...topics])].filter((t) => topics.includes(t));
    setRow({ chosen: topics, front: swiped === chosen ? row.front : front });
  }
  const isFront = (t: (typeof TABS)[number]) => t.slug !== undefined && row.front.includes(t.slug);
  const tabs = [TABS[0], ...row.front.map((slug) => TABS.find((t) => t.slug === slug)!), ...TABS.slice(1).filter((t) => !isFront(t))];
  const only = (i: number) => (tabs[i].slug ? [tabs[i].slug] : []);
  // With one topic, or all of them, the pages sit side by side and can be swiped. Several topics
  // together make one list with no neighbors.
  const index = topics.length > 1 ? -1 : tabs.findIndex((t) => t.slug === topics[0]);
  const several = index < 0;
  const query = queryOf(topics, places, sort);

  const [feeds, setFeeds] = useState<Record<string, Feed>>({});
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [peek, setPeek] = useState<Peek | null>(null);
  const side = peek?.from === index ? peek : null;
  const feedOf = (q: string) => feeds[q] ?? (q === firstQuery ? firstFeed : undefined);

  const history = useHistory("discover");
  const [extra, setExtra] = useState<Extra>({});
  const [shown, setShown] = useState({ at: "", count: PAGE });
  // A page that was just swiped to has its first cards only, so that the next swipe finds it ready.
  const [brief, setBrief] = useState<string | null>(null);
  const placeOf = (q: string) => `${q} ${history?.version ?? 0}`;
  const listOf = (q: string) => {
    const feed = feedOf(q);
    return feed && layOut(feed, extra, history, q === brief ? PEEK : shown.at === placeOf(q) ? shown.count : PAGE);
  };
  const missing = listOf(query)?.missing.join(",") ?? "";
  const ready = failed[query] || (feedOf(query) !== undefined && !missing);
  // After a tap the stories on the page stay until the new ones are here, and then make way for them.
  // After a swipe the new ones have already slid in.
  const [drawn, setDrawn] = useState(query);
  if (drawn !== query && swiped === chosen) setDrawn(query);
  const at = placeOf(drawn);
  const current = feedOf(drawn);
  const list = listOf(drawn);
  const lead = history && !current?.sort && list?.fresh[0]?.id;
  useReveal(history !== null);
  useEffect(() => {
    if (current) learnFrom(current);
  }, [current]);
  useEffect(() => {
    if (lead) markLed(lead);
  }, [lead, history]);
  const top = history ? (list?.fresh[0] ?? list?.old[0])?.id : undefined;
  useEffect(() => {
    if (top) startBeside(drawn, top);
  }, [drawn, top]);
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
    setFailed((f) => (f[q] ? { ...f, [q]: false } : f));
    try {
      const res = await fetch(`/api/stories?${q}&show=${PAGE}`);
      if (!res.ok) throw new Error(String(res.status));
      const feed = (await res.json()) as Feed;
      for (const c of feed.cards.slice(0, 8)) new Image().src = `/art/${c.picture}.svg`;
      setFeeds((f) => ({ ...f, [q]: feed }));
      setFailed((f) => ({ ...f, [q]: false }));
    } catch {
      asked.current.delete(q);
      setFailed((f) => ({ ...f, [q]: true }));
    }
  };

  // This topic if it is missing, then its neighbors so a swipe has something to show. Whoever is
  // swiping gets more of them, to stay ahead of quick swipes.
  const prefetch = useEffectEvent(() => {
    const steps = swiped === chosen ? [1, -1, 2, -2, 3, -3] : [1, -1];
    const beside = several ? [] : steps.map((n) => index + n).filter((i) => tabs[i]);
    for (const q of [query, ...beside.map((i) => queryOf(only(i), places, sort))]) {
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
  const paint = (from: number, to: number, share: number, slide: boolean, pillSlides = slide) => {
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
    pill.current.style.transition = pillSlides ? `transform ${EASE}, width ${EASE}` : "none";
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

  /** Notes where the chips are and their colors, so that they can glide and fade to the new ones. */
  const spots = useRef<{ scroll: number; chips: Map<Element, { left: number; on: boolean; look: Keyframe }> } | null>(null);
  const noteSpots = () => {
    const bar = chips.current;
    if (!bar) return;
    const noted = [...bar.querySelectorAll(".chip")].map((c) => {
      const on = c.hasAttribute("aria-current");
      const { backgroundColor, color } = getComputedStyle(c);
      // The yellow of a single topic belongs to the pill.
      const yellow = on && !several && !bar.dataset.moving && pill.current;
      const look = { backgroundColor: yellow ? getComputedStyle(yellow).backgroundColor : backgroundColor, color };
      return [c, { left: c.getBoundingClientRect().left, on, look }] as const;
    });
    spots.current = { scroll: bar.scrollLeft, chips: new Map(noted) };
  };
  const glideChips = () => {
    const bar = chips.current;
    const before = spots.current;
    spots.current = null;
    if (!bar || !before) return;
    // The row stays where the reader scrolled it, so they can go on choosing from there.
    bar.scrollTo({ left: before.scroll, behavior: "instant" });
    if (calm()) return;
    for (const chip of before.chips.keys()) chip.getAnimations().forEach((a) => a.cancel());
    const how = { duration: GLIDE_MS, easing: GLIDE };
    const moves = [...before.chips].flatMap(([chip, was]) => {
      const by = was.left - chip.getBoundingClientRect().left;
      const all: Animation[] = [];
      if (Math.abs(by) >= 1) all.push(chip.animate([{ transform: `translateX(${by}px)` }, { transform: "none" }], how));
      if (was.on !== chip.hasAttribute("aria-current")) all.push(chip.animate([was.look, {}], { ...how, duration: GLIDE_MS / 2 }));
      return all.map((a) => a.finished);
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
  const caught = useRef(false); // the page arrived early, and the pill is still on its way
  const settle = useEffectEvent(() => {
    paint(index, index, 0, false, caught.current);
    caught.current = false;
    chips.current?.setAttribute("data-live", "");
    const first = settled.current === null;
    if (first) centerChip(several ? tabs.findIndex((t) => t.slug === topics[0]) : index, "instant");
    glideChips();
    settled.current = query;
    busy.current = false;
  });
  useLayoutEffect(() => settle(), [index, query]);

  // The new stories are on the page: start at the top of them.
  const stories = useRef<HTMLDivElement>(null);
  const before = useRef(drawn);
  useLayoutEffect(() => {
    if (before.current === drawn) return;
    before.current = drawn;
    if (!frame.current) return;
    const top = frame.current.getBoundingClientRect().top + window.scrollY - 68;
    if (window.scrollY > top) window.scrollTo({ top, behavior: "instant" });
  }, [drawn]);
  // Once they are loaded, the old stories fade out and the new ones fade in.
  useEffect(() => {
    const box = stories.current;
    if (drawn === query || !ready || !box) return;
    let left = false;
    const out = calm() ? null : box.animate([{}, { opacity: 0 }], { duration: 200, easing: "ease-in", fill: "forwards" });
    void Promise.resolve(out?.finished).then(
      () => {
        if (left) return;
        setDrawn(query);
        if (out) box.animate([{ opacity: 0 }, {}], { duration: 380, easing: "ease-out" });
      },
      () => {},
    );
    return () => {
      left = true;
      out?.cancel();
    };
  }, [drawn, query, ready]);

  /** Whether there are more topics past the right edge. */
  const noteMore = () => {
    const bar = chips.current;
    bar?.toggleAttribute("data-more", bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 12);
  };
  const rest = useEffectEvent(() => {
    paint(index, index, 0, false);
    noteMore();
  });
  useEffect(() => {
    const again = () => rest();
    again();
    window.addEventListener("resize", again);
    void document.fonts.ready.then(again);
    return () => window.removeEventListener("resize", again);
  }, []);

  const go = (next: StoryCategory[]) => {
    setTurned(null);
    window.history.replaceState(null, "", feedHref({ topics: next, places, sort }));
  };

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

  const resting = useRef(0);
  /** Draws the rest of the page once the reader stops swiping. */
  const rested = () => {
    clearTimeout(resting.current);
    resting.current = window.setTimeout(() => {
      if (drag.current.on || busy.current) return rested();
      startTransition(() => setBrief(null));
    }, REST_MS);
  };

  /** Ends the slide under way at once. The page goes the rest of its way while the reader already
   * swipes on. */
  const land = useRef<(() => void) | null>(null);

  const slideTo = (i: number, dir: 1 | -1) => {
    busy.current = true;
    play("tick");
    const next = only(i);
    const arrive = (early: boolean) => {
      clearTimeout(timer);
      clearTimeout(tidy.current);
      land.current = null;
      const el = strip.current;
      if (!el || !frame.current) return; // another page is open by now
      const left = early ? new DOMMatrix(getComputedStyle(el).transform).m41 + dir * frame.current.clientWidth : 0;
      const far = Math.abs(left) > 8;
      caught.current = early;
      flushSync(() => {
        setSwiped(next.join());
        setTurned({ address, topics: next });
        setBrief(queryOf(next, places, sort));
        setPeek(far ? { from: i, index, side: -dir as 1 | -1, top: 0 } : null);
      });
      window.history.replaceState(null, "", feedHref({ topics: next, places, sort }));
      if (far) {
        el.animate([{ translate: `${left}px 0` }, { translate: "0 0" }], { duration: CATCH_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
        tidy.current = window.setTimeout(() => setPeek(null), CATCH_MS);
      }
      rested();
    };
    centerChip(i, calm() ? "instant" : "smooth");
    let timer = 0;
    if (calm()) return arrive(false);
    paint(index, i, dir, true);
    timer = window.setTimeout(() => arrive(false), SLIDE_MS);
    land.current = () => arrive(true);
  };

  /** Adds a topic or takes it off. */
  const tapChip = (tapped: number) => {
    if (busy.current) return;
    const { slug } = tabs[tapped];
    const next = slug ? toggleTopic(topics, slug) : [];
    if (next.join() === chosen) return;
    play("tick");
    setSwiped(null);
    setPeek(null);
    noteSpots();
    go(next);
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

  /** The end of a swipe. Says whether the page turns. */
  const release = (turn = false) => {
    const { dx, speed, dir } = drag.current;
    drag.current = { ...drag.current, on: false, dx: 0, t: 0, dir: 0 };
    const width = frame.current?.clientWidth || 1;
    const next = index + dir;
    const along = Math.sign(speed) === Math.sign(dx);
    if (dir && !several && tabs[next] && (turn || Math.abs(dx) > width / 4 || (along && Math.abs(speed) > 0.4))) {
      slideTo(next, dir as 1 | -1);
      return true;
    }
    paint(index, index, 0, true);
    putAway();
    return false;
  };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || !e.isPrimary || lookNow() === "list") return;
    land.current?.();
    if (busy.current) return;
    drag.current = { on: false, x: e.clientX, y: e.clientY, t: 0, dx: 0, speed: 0, dir: 0 };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (e.pointerType === "mouse" || busy.current || !e.isPrimary || isPulling() || lookNow() === "list") return;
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

  // Two fingers sideways on a trackpad. A push turns one page, and what it still sends after that is
  // ignored. The next push counts at once, even while the page is sliding.
  const wheel = useRef({ x: 0, spent: false, push: null as Push | null, timer: 0, pause: 0 });
  const onWheel = useEffectEvent((e: WheelEvent) => {
    const w = wheel.current;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || lookNow() === "list") return;
    e.preventDefault();
    const { push, fresh } = nextStep(w.push, e.deltaX);
    w.push = push;
    clearTimeout(w.pause);
    w.pause = window.setTimeout(() => (w.push = null), PAUSE_MS);
    if (fresh && w.spent) {
      w.spent = false;
      // The page changes under this step, so the push is followed from the next one on.
      if (land.current) return land.current();
    }
    clearTimeout(w.timer);
    if (w.spent || busy.current) return;
    w.x -= e.deltaX;
    follow(w.x, e.timeStamp);
    const letGo = (turn = false) => {
      w.x = 0;
      w.spent = release(turn) || turn;
    };
    if (Math.abs(w.x) > Math.min((frame.current?.clientWidth ?? 1) * 0.35, FAR)) {
      letGo(true);
    } else {
      w.timer = window.setTimeout(() => letGo(), 110);
    }
  });
  useEffect(() => {
    const el = frame.current;
    const turn = (e: WheelEvent) => onWheel(e);
    el?.addEventListener("wheel", turn, { passive: false });
    return () => el?.removeEventListener("wheel", turn);
  }, []);

  const incoming = side ? queryOf(only(side.index), places, sort) : "";
  const ahead = side ? feedOf(incoming) : undefined;
  const choose = (next: Partial<Picks>) => window.history.replaceState(null, "", feedHref({ topics, places, sort, ...next }));

  return (
    <div className="relative">
      <nav
        ref={chips}
        aria-label="Topics"
        data-several={several ? "" : undefined}
        onScroll={noteMore}
        onPointerDown={() => land.current?.()}
        className="topics sticky top-1.5 z-[5] -mt-[156px] mb-[104px] flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] tablet:-mt-[126px] tablet:mb-[74px] tablet:px-7 desk:px-9"
      >
        <span ref={pill} aria-hidden="true" className="pill" />
        {tabs.map((t, i) => (
          <Link
            key={t.label}
            href={feedHref({ topics: t.slug ? toggleTopic(topics, t.slug) : [], places, sort })}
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
        {/* For a mouse, which has no way to push the row along. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          className="topics-more"
          onClick={() => chips.current?.scrollBy({ left: chips.current.clientWidth * 0.6, behavior: calm() ? "instant" : "smooth" })}
        >
          <span className="-rotate-90">
            <Icon name="down" size={22} weight={2.4} />
          </span>
        </button>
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
          <div className="feed-page flex flex-col gap-4 pt-3">
            <div className="feed-bar relative flex items-center justify-between gap-2">
              <div className="not-beside flex min-w-0">
                <PlacePicker picked={places} onPick={(next) => choose({ places: next })} />
              </div>
              {current && (
                <NewStories
                  key={`${drawn} ${current.now}`}
                  query={drawn}
                  shown={current.order}
                  onShow={refreshNow}
                />
              )}
              <div className="not-beside flex-none">
                <SortPicker picked={sort} onPick={(next) => choose({ sort: next })} />
              </div>
            </div>
            {drawn !== query && !ready && (
              <div role="status" className="feed-wait">
                <div>
                  <span className="sr-only">Loading stories</span>
                  <span className="hop block">
                    <Acorn size={34} />
                  </span>
                </div>
              </div>
            )}
            <div
              ref={stories}
              data-waiting={(drawn !== query && !ready) || undefined}
              className="sorted feed"
              onClickCapture={(e) => {
                // Beside the list there is room for the story, so it opens there and the list stays.
                if (lookNow() !== "list" || e.metaKey || e.ctrlKey || e.shiftKey) return;
                const link = (e.target as Element).closest('a[href^="/story/"]');
                if (!link) return;
                e.preventDefault();
                play("tick");
                pickBeside(Number(link.getAttribute("href")!.split("/")[2]));
              }}
            >
              <Cards
                feed={current}
                list={list}
                failed={failed[drawn]}
                filtered={drawn !== ""}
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
              className="feed-page absolute w-full pt-[72px]"
              style={{ left: `${side.side * 100}%`, top: side.top }}
            >
              <div className="feed">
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
        <button type="button" onClick={onMore} className="feed-whole btn btn-ghost self-center justify-self-center">
          Show more stories
        </button>
      ) : (
        <p className="feed-whole py-2 text-center text-sm text-muted">That&apos;s every story for now.</p>
      )}
      <SmallPrint className="feed-whole" />
    </>
  );
}
