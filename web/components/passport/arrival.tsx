"use client";

import Link from "next/link";
import { useEffect } from "react";
import { cameFromHouse } from "@/lib/house-visit";
import { newsOf } from "@/lib/passport";
import { placeName } from "@/lib/present";
import { usePushOffer } from "@/lib/push";
import { play } from "@/lib/sound";
import { closeArrival, openAt, useArrival, useStamps } from "@/lib/stamps";
import { Icon } from "../icons";
import { InkStamp } from "./ink-stamp";

const SHOWN_MS = 7000;

/** Tells the reader that the story they are reading has stamped their passport. */
export function StampArrival() {
  const stamp = useArrival();
  const stamps = useStamps();
  const other = usePushOffer(); // one thing at a time
  useEffect(() => {
    if (!stamp || other) return;
    const timer = setTimeout(closeArrival, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [stamp, other]);
  const { name } = placeName(stamp?.country ?? null);
  return (
    <div role="status" className="toast z-[9]">
      {stamp && stamps && !other && (
        <div className="undo pointer-events-auto relative flex items-center gap-3.5 rounded-[14px] border-[1.5px] border-[#8fa598] bg-head p-3 pr-12 text-head-ink">
          <span className="flex h-[92px] w-[116px] flex-none items-center justify-center rounded-[4px_12px_12px_4px] bg-[#f8eed7]">
            <span className="stamp-lands w-[96px]" style={{ animationDelay: "160ms" }}>
              <InkStamp stamp={stamp} />
            </span>
          </span>
          <p className="min-w-0 text-[15px] leading-[1.4]">
            <Link
              href="/passport"
              onNavigate={() => {
                play("page");
                cameFromHouse(); // forgotten: this way leads back to the story
                openAt(stamp.country, true);
                closeArrival();
              }}
              className="block font-semibold after:absolute after:inset-0"
            >
              {name} is in your passport
            </Link>
            <span className="text-head-muted">{newsOf(stamp, stamps)}</span>
          </p>
          <button type="button" aria-label="Close" onClick={closeArrival} className="absolute top-0.5 right-0.5 z-[1] flex size-11 items-center justify-center">
            <Icon name="close" size={20} />
          </button>
        </div>
      )}
    </div>
  );
}
