"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { othersFollowing } from "@/lib/count";
import { useFollows } from "@/lib/follows";
import { followers, withYou } from "@/lib/present";

/** How many people follow a story. Once the reader is one of them, it says how many others there are. */
export function FollowCount({ id, known, otherwise = null, ask = false, className = "" }: {
  id: number;
  /** The number as it was when the page was made, some minutes ago. */
  known: number;
  /** What to show instead of the number, until the reader has just followed it. */
  otherwise?: ReactNode;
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

  const joined = on && others !== null;
  const text = joined ? withYou(others) : otherwise ? null : followers(known);
  return (
    <p aria-live="polite" className={className}>
      {text && (
        <span key={text} className={joined ? "arrive" : undefined}>
          {text}
        </span>
      )}
      {!joined && otherwise}
    </p>
  );
}
