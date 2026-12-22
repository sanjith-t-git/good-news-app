"use client";

import Link from "next/link";
import { play } from "@/lib/sound";
import { Icon } from "./icons";
import { menuPicked } from "./page-slide";

/** The way to the account and settings, at the top right of Discover. */
export function AccountButton() {
  return (
    <Link
      href="/account"
      aria-label="Account"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        play("tick");
        menuPicked();
      }}
      className="flex size-[46px] flex-none wide:hidden items-center justify-center rounded-full bg-head text-head-ink"
      style={{ border: "var(--chip-border)" }}
    >
      <Icon name="person" size={21} weight={1.8} />
    </Link>
  );
}
