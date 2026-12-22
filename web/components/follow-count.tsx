"use client";

import { useEffect, useRef, useState } from "react";
import { othersFollowing } from "@/lib/count";
import { useFollows } from "@/lib/follows";
import { followers, withYou } from "@/lib/present";

/** How many people follow a story. Once the reader is one of them, it says how many others there are. */
export function FollowCount({ id, known, otherwise = null, ask = false, className = "" }: {
  id: number;
  /** The number as it was when the page was made, some minutes ago. */
  known: number;
  /** What to say while nobody follows it. */
  otherwise?: string | null;
  /** Also look the others up for a story that was followed before. A list doesn't, to ask for less. */
  ask?: boolean;
  className?: string;
}) {
  const follows = useFollows();
  const on = follows?.includes(id) ?? false;
  const [others, setOthers] = useState<number | null>(null);
  const was = useRef<boolean | null>(null);

  const ready = follows !== null;
  useEffect(() => {
    if (!ready) return;
    const before = was.current;
    was.current = on;
    if (!on || (before === null && !ask)) return;
    let gone = false;
    othersFollowing(id).then((n) => !gone && setOthers(n), () => {});
    return () => {
      gone = true;
    };
  }, [ready, on, id, ask]);

  const text = on && others !== null ? withYou(others) : (followers(known) ?? otherwise);
  return (
    <p aria-live="polite" className={className}>
      {text && (
        <span key={text} className={on && others !== null ? "arrive" : undefined}>
          {text}
        </span>
      )}
    </p>
  );
}
