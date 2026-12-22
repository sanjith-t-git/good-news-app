"use client";

import { useSyncExternalStore } from "react";

/** The story shown beside the list. It starts with the first one of the list, until the reader picks. */
export type Beside = { id: number | null; list: string; picked: boolean };

const NOTHING: Beside = { id: null, list: "", picked: false };
let now = NOTHING;
const listeners = new Set<() => void>();
const set = (next: Beside) => {
  now = next;
  listeners.forEach((fn) => fn());
};

/** Says which story a list starts with. A story the reader picked stays until they go to another list. */
export function startBeside(list: string, id: number) {
  if (now.list === list && (now.picked || now.id === id)) return;
  set({ id, list, picked: false });
}
export const pickBeside = (id: number) => set({ ...now, id, picked: true });

export const useBeside = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => now,
    () => NOTHING,
  );
