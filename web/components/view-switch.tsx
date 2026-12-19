"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { play } from "@/lib/sound";
import { Icon } from "./icons";
import { menuPicked } from "./page-slide";

const VIEWS = [
  { href: "/", label: "Stories", icon: "list" },
  { href: "/reels", label: "Reels", icon: "reels" },
] as const;
export type View = (typeof VIEWS)[number]["href"];

/** Turns Discover between its list and one story at a time. */
export function ViewSwitch({ view }: { view: View }) {
  // The yellow mark moves on the tap itself, without waiting for the other view.
  const router = useRouter();
  const [picked, setPicked] = useState<View>(view);
  useLayoutEffect(() => () => setPicked(view), [view]);
  return (
    <nav
      aria-label="View"
      className="relative flex h-[46px] flex-none rounded-full bg-head p-[3px] text-head-ink"
      style={{ border: "var(--chip-border)" }}
    >
      <span
        aria-hidden="true"
        className="tab-mark absolute inset-y-[3px] left-[3px] w-[50px] rounded-full bg-sun"
        style={{ transform: picked === "/" ? undefined : "translateX(100%)" }}
      />
      {VIEWS.map((v) => (
        <Link
          key={v.href}
          href={v.href}
          aria-label={v.label}
          aria-current={v.href === view ? "page" : undefined}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            if (v.href === view) return e.preventDefault();
            play("tick");
            menuPicked();
            setPicked(v.href);
            // The chosen topic and place hold in the other view too.
            if (location.search) {
              e.preventDefault();
              router.push(v.href + location.search);
            }
          }}
          className={`relative flex w-[50px] items-center justify-center rounded-full ${picked === v.href ? "text-on-sun" : ""}`}
        >
          <Icon name={v.icon} size={21} weight={1.8} />
        </Link>
      ))}
    </nav>
  );
}
