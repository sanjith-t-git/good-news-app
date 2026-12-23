"use client";

import { useLayoutEffect, useRef } from "react";
import { toggleFollow, useFollows } from "@/lib/follows";
import { offerPush } from "@/lib/push";
import { meet } from "@/lib/taste";
import { Icon } from "./icons";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function FollowButton({
  id,
  title,
  lead = false,
  large = false,
  onUnfollow,
}: {
  id: number;
  title: string;
  /** The longer label, for the story that leads a page. */
  lead?: boolean;
  large?: boolean;
  /** Takes over what happens when a followed story is let go. */
  onUnfollow?: () => void;
}) {
  const on = useFollows()?.includes(id) ?? false;
  const button = useRef<HTMLButtonElement>(null);
  const width = useRef<number | null>(null); // set by a press, until the new label is in

  const label = on ? "Following" : lead ? "Follow story" : "Follow";

  /** Goes in, springs a little past its size, and settles. */
  const press = () => {
    const el = button.current;
    if (!el || calm()) return;
    width.current = el.offsetWidth;
    const now = getComputedStyle(el).transform;
    for (const a of el.getAnimations()) if (a.id === "press") a.cancel();
    el.animate(
      [
        { transform: now === "none" ? "scale(1)" : now, easing: "cubic-bezier(0.3, 0, 0.4, 1)" },
        { transform: "scale(0.86)", offset: 0.24, easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
        { transform: "scale(1.07)", offset: 0.56, easing: "ease-in-out" },
        { transform: "scale(0.985)", offset: 0.8, easing: "ease-in-out" },
        { transform: "scale(1)" },
      ],
      { id: "press", duration: 520 },
    );
  };

  // The label changes length, so the button grows or shrinks to it instead of jumping.
  useLayoutEffect(() => {
    const from = width.current;
    width.current = null;
    const el = button.current;
    if (!el || from === null || from === el.offsetWidth) return;
    el.animate([{ width: `${from}px` }, { width: `${el.offsetWidth}px` }], {
      duration: 300,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    });
  }, [on]);

  return (
    <button
      ref={button}
      type="button"
      aria-pressed={on}
      aria-label={`${label}: ${title}`}
      onClick={() => {
        press();
        if (on && onUnfollow) onUnfollow();
        else {
          toggleFollow(id);
          meet([id]);
          if (!on) offerPush();
        }
      }}
      className={`btn follow relative z-[1] gap-1.5 whitespace-nowrap ${on ? "btn-ghost" : "btn-sun"} ${large ? "min-h-[50px] px-7 text-base" : ""}`}
    >
      {on && (
        <span className="pop">
          <Icon name="check" size={18} weight={2.4} />
        </span>
      )}
      {label}
    </button>
  );
}
