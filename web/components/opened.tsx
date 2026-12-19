"use client";

import { useEffect } from "react";
import { markSeen } from "@/lib/seen";

/** Opening a story counts as seeing it. */
export function Opened({ id }: { id: number }) {
  useEffect(() => markSeen(id), [id]);
  return null;
}
