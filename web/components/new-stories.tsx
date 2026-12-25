"use client";

import { useEffect, useState } from "react";
import type { Feed } from "@/lib/stories";

const EVERY = 3 * 60 * 1000;

/** Checks quietly for stories that arrived after this list was made, and offers to show them. */
export function NewStories({ query, shown, onShow }: { query: string; shown: number[]; onShow: () => unknown }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/stories?${query}&show=0`);
        if (!res.ok) return;
        // Not by the highest number: a story saved earlier can get its text later than others.
        const known = new Set(shown);
        const { order }: Feed = await res.json();
        setReady(order.some((id) => !known.has(id)));
      } catch {
        // Offline: the next check tries again.
      }
    };
    const timer = setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [query, shown]);

  return (
    // A phone has no room between the two choices, so there it lies over the top of the list.
    <div aria-live="polite" className="flex-none max-sm:absolute max-sm:top-full max-sm:left-1/2 max-sm:z-10 max-sm:mt-1 max-sm:-translate-x-1/2">
      {ready && (
        <button
          type="button"
          onClick={onShow}
          className="min-h-11 rounded-full bg-soft px-4 text-sm font-semibold"
          style={{ border: "var(--sun-border)" }}
        >
          New stories
        </button>
      )}
    </div>
  );
}
