"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

let fromMenu = false;

/** Called as the reader picks a page in the bottom menu, so only those changes are animated. */
export function menuPicked() {
  fromMenu = true;
}

/** Wraps a whole page so it fades and rises into place after a pick in the bottom menu. Only the
 * arriving page moves, and only by opacity and transform, so a long page costs no more than a
 * short one. The effect runs each time a kept page is shown again, not just the first time. */
export function PageSlide({ children }: { children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!fromMenu) return;
    fromMenu = false;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    page.current?.animate(
      [
        { opacity: 0.3, transform: "translateY(10px)" },
        { opacity: 1, transform: "none" },
      ],
      { id: "page-in", duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, []);
  return <div ref={page}>{children}</div>;
}
