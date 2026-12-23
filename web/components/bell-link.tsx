"use client";

import Link from "next/link";
import { useUnread } from "@/lib/news";
import { play } from "@/lib/sound";
import { Icon } from "./icons";
import { RedDot } from "./news-list";
import { menuPicked } from "./page-slide";

/** The way to the notifications, at the top right of Discover. */
export function BellLink() {
  const unread = useUnread() > 0;
  return (
    <Link
      href="/notifications"
      aria-label={unread ? "Notifications, with something new" : "Notifications"}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        play("tick");
        menuPicked();
      }}
      className="relative flex size-[46px] flex-none items-center justify-center rounded-full bg-head text-head-ink"
      style={{ border: "var(--chip-border)" }}
    >
      <Icon name="bell" size={21} weight={1.8} />
      <RedDot className="top-0 right-0" />
    </Link>
  );
}
