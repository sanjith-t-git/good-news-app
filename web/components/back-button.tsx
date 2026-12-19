"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { cameFromList } from "@/lib/visit";
import { Icon } from "./icons";

/** Returns to the list the reader came from, at the same spot. Someone who opened a shared link
 * has no list to return to, so they go to Discover. */
export function BackButton() {
  const router = useRouter();
  return (
    <Link
      href="/"
      aria-label="Back to stories"
      className="round absolute top-4 left-4 z-[2]"
      onClick={(e) => {
        if (!cameFromList() || e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        router.back();
      }}
    >
      <Icon name="back" weight={2.2} />
    </Link>
  );
}
