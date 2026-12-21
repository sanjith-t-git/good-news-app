"use client";

import { useEffect } from "react";
import type { Trait } from "@/lib/mix";
import { markSeen } from "@/lib/seen";
import { readStory } from "@/lib/stamps";
import { open } from "@/lib/taste";

/** Opening a story counts as seeing it, and as a sign that the reader likes stories like it. Staying
 * for a few seconds stamps its country into the passport. */
export function Opened({ id, kind, topic, country }: { id: number } & Trait) {
  useEffect(() => {
    markSeen(id);
    open(id, { kind, topic, country });
  }, [id, kind, topic, country]);
  useEffect(() => readStory(id, country), [id, country]);
  return null;
}
