"use client";

import Link from "next/link";
import { memo } from "react";
import { useBeside } from "@/lib/beside";
import { useLook } from "@/lib/layout";
import { isLiving } from "@/lib/living";
import { isCompleted, placeName, standingOf, timeAgo, topicLabel, type Picture } from "@/lib/present";
import { useSeen } from "@/lib/seen";
import type { Card, Story } from "@/lib/stories";
import type { StoryStatus } from "@/lib/taxonomy";
import { Art } from "./art";
import { FollowCount } from "./follow-count";
import { Icon } from "./icons";
import { HoverArt } from "./living";
import { StandingTag, StoryAction } from "./story-action";

export function Meta({ story, extra, short = false }: { story: Pick<Story, "country" | "category">; extra?: string | null; short?: boolean }) {
  const { name, flag } = placeName(story.country);
  const topic = topicLabel(story.category, short);
  return (
    <p className="flex items-center gap-[7px] text-[13px] leading-[1.3] text-muted">
      {flag ? (
        <span aria-hidden="true" className="text-base leading-none">
          {flag}
        </span>
      ) : (
        <Icon name="globe" size={17} />
      )}
      <span>{[name, topic, extra?.replaceAll(" ", "\u00a0")].filter(Boolean).join(" · ")}</span>
    </p>
  );
}

/** Where the story stands. Whoever has just followed it reads there how many others do. */
function Activity({ story }: { story: Card }) {
  return (
    <FollowCount
      id={story.id}
      known={story.followers}
      otherwise={<StandingTag story={story} following={story.followers} />}
      className="text-[13px] leading-[1.35] text-muted"
    />
  );
}

/** Whether this is the story that stands open beside the list. */
function useOpen(id: number) {
  const beside = useLook() === "list";
  const open = useBeside().id === id;
  return beside && open;
}

const CardArt = (p: { name: Picture; className: string; eager?: boolean }) => (isLiving(p.name) ? <HoverArt {...p} /> : <Art {...p} />);

// The same two cards make the phone's list, the grid and the rows beside an open story. Where their
// parts go is decided in app/globals.css.

export const HeroCard = memo(function HeroCard({ story, now }: { story: Card; now: number }) {
  const seen = useSeen(story.id);
  const open = useOpen(story.id);
  return (
    <article ref={seen} data-open={open || undefined} className="card story-card story-lead">
      <CardArt name={story.picture} className="art-hero" eager />
      <div className="story-words">
        <Meta story={story} extra={timeAgo(story.at, now, true)} />
        <h2>
          <Link href={`/story/${story.id}`} aria-current={open || undefined} className="after:absolute after:inset-0">
            {story.title}
          </Link>
        </h2>
        {story.text && <p className="story-text">{story.text}</p>}
        <div className="story-foot">
          <Activity story={story} />
          <StoryAction story={story} lead />
        </div>
      </div>
    </article>
  );
});

export const SmallCard = memo(function SmallCard({ story, now }: { story: Card; now: number }) {
  const seen = useSeen(story.id);
  const open = useOpen(story.id);
  return (
    <article ref={seen} data-open={open || undefined} className="card story-card story-small">
      <h2>
        <Link href={`/story/${story.id}`} aria-current={open || undefined} className="after:absolute after:inset-0">
          {story.title}
        </Link>
      </h2>
      <div className="story-meta">
        <Meta story={story} short extra={timeAgo(story.at, now, true)} />
      </div>
      <CardArt name={story.picture} className="art-thumb" />
      {story.text && <p className="story-text">{story.text}</p>}
      <div className="story-foot">
        <Activity story={story} />
        <StoryAction story={story} />
      </div>
    </article>
  );
});

/** The steps a story has been through. A completed story had one step, and it was the whole story. */
export function Track({ status, complete }: { status: StoryStatus; complete: boolean | null }) {
  const whole = isCompleted({ status, complete });
  const step = whole ? 2 : standingOf({ status, complete }).step;
  const last = status === "ended_differently" || status === "closed" ? "Ended" : "Resolved";
  const labels = whole ? ["Reported", "Completed"] : ["Started", "Developing", last];
  return (
    <ol className="flex items-start gap-1.5">
      {labels.map((label, i) => {
        const done = i < step;
        return (
          <li
            key={label}
            aria-current={i === step - 1 ? "step" : undefined}
            className={`flex items-start gap-1.5 ${i ? "flex-1" : "flex-none"}`}
          >
            {i > 0 && (
              <span aria-hidden="true" className={`mt-1.5 h-1 flex-1 rounded-sm ${done ? "bg-go" : "bg-line"}`} />
            )}
            <span className="flex flex-none flex-col items-center gap-[5px]">
              <span
                aria-hidden="true"
                className={`size-4 rounded-full border-2 ${done ? "border-go bg-go" : "border-muted"}`}
              />
              <span
                className={`text-[13px] ${i === step - 1 ? "font-semibold" : ""} ${done ? "" : "text-muted"}`}
              >
                {label}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function FeedSkeleton() {
  return (
    <div role="status" className="feed feed-whole">
      <span className="sr-only">Loading stories</span>
      <div className="card story-card story-lead">
        <div className="art bone rounded-none" />
        <div className="story-words">
          <div className="bone h-4 w-2/5" />
          <div className="bone h-6 w-11/12" />
          <div className="bone h-6 w-3/5" />
          <div className="bone mt-2 h-11 w-32 self-end rounded-full" />
        </div>
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="card flex flex-col gap-3 p-3.5 nth-[n+5]:hidden tablet:nth-[n+5]:flex">
          <div className="flex gap-3">
            <div className="flex flex-1 flex-col gap-3">
              <div className="bone h-5 w-11/12" />
              <div className="bone h-5 w-3/5" />
              <div className="bone h-4 w-2/5" />
            </div>
            <div className="bone size-[104px]" />
          </div>
          <div className="bone h-14 w-full" />
        </div>
      ))}
    </div>
  );
}

export function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="feed-whole flex flex-col items-start gap-3 rounded-[14px] bg-soft p-4">
      <h2 className="text-[17px] leading-[1.25]">{title}</h2>
      {children}
    </div>
  );
}
