"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { play } from "@/lib/sound";
import { Acorn } from "./acorn";
import { menuPicked } from "./page-slide";
import { refreshNow } from "./pull-refresh";

type Look = { /** Only the acorn, for pages where the logo lies over a picture. */ small?: boolean };

function Logo({ small = false, path }: Look & { path: string | null }) {
  return (
    <Link
      href="/"
      aria-label="Goody, go to Discover"
      className="logo flex w-fit items-center gap-[9px]"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        if (path === "/" || path === "/reels") {
          // Already on Discover, in either view: refresh it.
          e.preventDefault();
          if (!refreshNow()) window.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          play("tick");
          menuPicked();
        }
      }}
    >
      <span
        className={`flex items-center justify-center bg-sun text-on-sun ${small ? "size-[46px] rounded-[14px]" : "size-9 rounded-[10px]"}`}
        style={small ? { border: "var(--sun-border)" } : undefined}
      >
        <Acorn size={small ? 30 : 26} />
      </span>
      {!small && <span className="text-[22px] font-bold tracking-[-0.01em]">Goody</span>}
    </Link>
  );
}

function LiveLogo(look: Look) {
  return <Logo {...look} path={usePathname()} />;
}

/** Goes to Discover from anywhere. On Discover itself it refreshes the stories. */
export function HomeLogo(look: Look) {
  return (
    <Suspense fallback={<Logo {...look} path={null} />}>
      <LiveLogo {...look} />
    </Suspense>
  );
}
