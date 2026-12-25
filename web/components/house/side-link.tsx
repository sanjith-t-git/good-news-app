"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { goingFromHouse } from "@/lib/house-visit";
import { play, type Sound } from "@/lib/sound";
import { menuPicked } from "../page-slide";

const DIVE_MS = 240;

/** Something beside the tree that leads to a page of its own. It opens under a mouse, and a tap goes in through the
 * opening. */
export function SideLink({ href, label, name, className, hover, open, children }: {
  href: string;
  /** What a screen reader says. */
  label: string;
  name: string;
  className: string;
  /** The sounds of a mouse coming over it, and of going in. */
  hover: Sound;
  open: Sound;
  children: ReactNode;
}) {
  const router = useRouter();
  const going = useRef(0);
  useEffect(() => () => {
    clearTimeout(going.current);
    going.current = 0;
  }, []);
  return (
    <Link
      href={href}
      prefetch
      aria-label={label}
      className={className}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse" && !going.current) play(hover);
      }}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        if (going.current) return;
        play(open);
        const enter = () => {
          going.current = 0;
          if (location.pathname !== "/house") return;
          goingFromHouse();
          menuPicked();
          router.push(href);
        };
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return enter();
        const link = e.currentTarget;
        link.dataset.open = "";
        const dive = link.querySelector("svg")!.animate(
          [{ transform: "none", opacity: 1 }, { transform: "scale(1.12)", opacity: 1, offset: 0.4 }, { transform: "translateY(18px) scale(2.3)", opacity: 0 }],
          { duration: DIVE_MS + 60, easing: "ease-in", fill: "forwards" },
        );
        going.current = window.setTimeout(enter, DIVE_MS);
        // As it was, for the way back.
        setTimeout(() => {
          dive.cancel();
          delete link.dataset.open;
        }, 1200);
      }}
    >
      {children}
      <span aria-hidden="true">{name}</span>
    </Link>
  );
}
