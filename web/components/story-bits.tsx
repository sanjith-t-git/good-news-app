"use client";

import Link from "next/link";
import { followers, isCompleted, placeName, standingOf, timeAgo, topicLabel } from "@/lib/present";
import { useSeen } from "@/lib/seen";
import type { Card, Story } from "@/lib/stories";
import type { StoryStatus } from "@/lib/taxonomy";
import { Art } from "./art";
import { Icon } from "./icons";
import { Completed, StoryAction } from "./story-action";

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
      <span>{[name, topic, extra].filter(Boolean).join(" · ")}</span>
    </p>
  );
}

const activity = (s: Card, now: number) => followers(s.follower_count) ?? timeAgo(s.last_update_at, now);

export function HeroCard({ story, now }: { story: Card; now: number }) {
  const seen = useSeen(story.id);
  return (
    <article ref={seen} className="card relative">
      <Art name={story.picture} className="art-hero h-[212px]" eager />
      <div className="flex flex-col gap-[11px] p-4">
        <Meta story={story} />
        <h2 className="text-2xl leading-[1.18]">
          <Link href={`/story/${story.id}`} className="after:absolute after:inset-0">
            {story.title}
          </Link>
        </h2>
        {story.text && <p className="text-[15px] leading-[1.45] text-muted">{story.text}</p>}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          {isCompleted(story) ? <Completed /> : <p className="text-[13px] text-muted">{activity(story, now)}</p>}
          <StoryAction story={story} lead />
        </div>
      </div>
    </article>
  );
}

export function SmallCard({ story, now }: { story: Card; now: number }) {
  const seen = useSeen(story.id);
  return (
    <article ref={seen} className="card relative flex flex-col gap-[11px] p-3.5">
      <div className="flex items-start gap-[13px]">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2 className="text-[17px] leading-[1.25] [overflow-wrap:anywhere]">
            <Link href={`/story/${story.id}`} className="after:absolute after:inset-0">
              {story.title}
            </Link>
          </h2>
          <Meta story={story} short />
        </div>
        <Art name={story.picture} className="art-thumb size-[104px] flex-none" />
      </div>
      {story.text && <p className="text-[15px] leading-[1.45] text-muted">{story.text}</p>}
      <div className="flex items-center justify-between gap-2">
        {isCompleted(story) ? <Completed /> : <p className="text-[13px] text-muted">{activity(story, now)}</p>}
        <StoryAction story={story} />
      </div>
    </article>
  );
}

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
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Loading stories</span>
      <div className="card">
        <div className="bone h-[212px] rounded-none" />
        <div className="flex flex-col gap-3 p-4">
          <div className="bone h-4 w-2/5" />
          <div className="bone h-6 w-11/12" />
          <div className="bone h-6 w-3/5" />
          <div className="bone mt-2 h-11 w-32 self-end rounded-full" />
        </div>
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="card flex flex-col gap-3 p-3.5">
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
    <div className="flex flex-col items-start gap-3 rounded-[14px] bg-soft p-4">
      <h2 className="text-[17px] leading-[1.25]">{title}</h2>
      {children}
    </div>
  );
}
