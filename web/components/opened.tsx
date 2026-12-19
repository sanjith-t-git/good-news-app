"use client";

import { useEffect } from "react";
import type { Trait } from "@/lib/mix";
import { markSeen } from "@/lib/seen";
import { open } from "@/lib/taste";

/** Opening a story counts as seeing it, and as a sign that the reader likes stories like it. */
export function Opened({ id, kind, topic, country }: { id: number } & Trait) {
  useEffect(() => {
    markSeen(id);
    open(id, { kind, topic, country });
  }, [id, kind, topic, country]);
  return null;
}
