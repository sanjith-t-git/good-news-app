"use client";

import { useEffect, useState } from "react";

const EVERY = 3 * 60 * 1000;

/** Checks quietly for stories that arrived after this list was made, and offers to show them. */
export function NewStories({ query, newest, onShow }: { query: string; newest: number; onShow: () => unknown }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/stories?${query}&show=0`);
        if (res.ok) setReady((await res.json()).newest > newest);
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
  }, [query, newest]);

  return (
    <div aria-live="polite" className="flex-none">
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
