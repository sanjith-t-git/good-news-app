"use client";

// What a reader can do with a story. Most stories are one finished report: there is nothing to
// follow, so instead of Follow they say "Story completed", and can be kept in the treehouse.

import { HOUSE_OPEN } from "@/lib/house-open";
import { toggleKeep, useKeeps } from "@/lib/keeps";
import { isCompleted, isOver, standingOf } from "@/lib/present";
import type { Card } from "@/lib/stories";
import { meet } from "@/lib/taste";
import { FollowButton } from "./follow-button";
import { Icon } from "./icons";

type Acted = Pick<Card, "id" | "title" | "status" | "complete">;

export function Completed({ large = false, children = "Story completed" }: { large?: boolean; children?: string }) {
  return (
    <span className={`flex items-center gap-1.5 font-semibold whitespace-nowrap text-go ${large ? "text-base" : "text-[13px]"}`}>
      <Icon name="check" size={large ? 20 : 16} weight={2.4} />
      {children}
    </span>
  );
}

/** Where a story stands, in the same place on every card. One that can still be followed is developing. */
export function StandingTag({ story, following = 0 }: { story: Pick<Card, "status" | "complete">; following?: number }) {
  if (isCompleted(story)) return <Completed />;
  if (story.status === "resolved") return <Completed>Resolved</Completed>;
  const over = isOver(story);
  return (
    <span className="flex items-center gap-[7px] text-[13px] leading-[1.35] font-semibold text-ink">
      {!over && <span aria-hidden="true" className="ml-[3px] size-2.5 flex-none rounded-full bg-sun" />}
      <span className={over ? "text-muted first-letter:uppercase" : undefined}>
        {over ? standingOf(story).name : "Developing"}
        {following > 0 && <span className="font-normal text-muted"> · {following.toLocaleString("en")} following</span>}
      </span>
    </span>
  );
}

export function KeepButton({ id, title, lead = false, large = false }: { id: number; title: string; lead?: boolean; large?: boolean }) {
  const on = useKeeps()?.some((k) => k.id === id) ?? false;
  const label = on ? "Kept" : lead ? "Keep in treehouse" : "Keep";
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${label}: ${title}`}
      onClick={() => {
        toggleKeep(id);
        meet([id]);
      }}
      className={`btn follow relative z-[1] gap-1.5 whitespace-nowrap ${on ? "btn-ghost" : "btn-sun"} ${large ? "min-h-[50px] px-7 text-base" : ""}`}
    >
      <span className={on ? "pop" : ""}>
        <Icon name={on ? "check" : "house"} size={18} weight={2.2} />
      </span>
      {label}
    </button>
  );
}

/** Follow for a story that is going on; Keep (or nothing, while the treehouse is closed) for a
 * completed one. */
export function StoryAction({ story, lead = false, large = false }: { story: Acted; lead?: boolean; large?: boolean }) {
  if (!isCompleted(story)) return <FollowButton id={story.id} title={story.title} lead={lead} large={large} />;
  return HOUSE_OPEN ? <KeepButton id={story.id} title={story.title} lead={lead} large={large} /> : null;
}
