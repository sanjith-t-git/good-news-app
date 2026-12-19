"use client";

import { toggleFollow, useFollows } from "@/lib/follows";
import { Icon } from "./icons";

export function FollowButton({
  id,
  title,
  kind,
  large = false,
}: {
  id: number;
  title: string;
  kind: "sun" | "ghost";
  large?: boolean;
}) {
  const on = useFollows()?.includes(id) ?? false;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`Follow: ${title}`}
      onClick={() => toggleFollow(id)}
      className={`btn relative z-[1] gap-1.5 ${on || kind === "ghost" ? "btn-ghost" : "btn-sun"} ${large ? "min-h-[50px] px-7 text-base" : ""}`}
    >
      {on && (
        <span className="pop">
          <Icon name="check" size={18} weight={2.4} />
        </span>
      )}
      {on ? "Following" : kind === "sun" ? "Follow story" : "Follow"}
    </button>
  );
}
