"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ComponentProps } from "react";
import { HOUSE_OPEN } from "@/lib/house-open";
import { play } from "@/lib/sound";
import { Icon } from "./icons";
import { menuPicked } from "./page-slide";
import { refreshNow } from "./pull-refresh";

const TABS: { href: string; label: string; icon: ComponentProps<typeof Icon>["name"] }[] = [
  { href: "/", label: "Discover", icon: "compass" },
  { href: "/following", label: "Following", icon: "mark" },
  ...(HOUSE_OPEN ? [{ href: "/house", label: "House", icon: "house" } as const] : []),
  { href: "/passport", label: "Passport", icon: "passport" },
];

function Tabs({ path }: { path: string | null }) {
  const here = path === "/reels" ? 0 : TABS.findIndex((t) => t.href === path || (t.href !== "/" && path?.startsWith(`${t.href}/`)));
  const further = here > 0 && path !== TABS[here].href; // in a page inside a tab, which the tab leads out of
  // Discover opens in the view the reader last used.
  const [view, setView] = useState("/");
  if ((path === "/" || path === "/reels") && path !== view) setView(path);
  // The mark moves on the tap itself, without waiting for the next page.
  const [going, setGoing] = useState<{ from: string | null; to: number } | null>(null);
  if (going && going.from !== path) setGoing(null);
  const marked = going?.from === path ? going.to : here;
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-10 flex h-(--tabs) bg-(--menu) px-3 pt-1.5 pb-[max(10px,env(safe-area-inset-bottom))]"
      style={{ borderTop: "var(--card-border)" }}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-3 top-1.5">
        <span
          className="tab-mark flex justify-center"
          style={{ width: `${100 / TABS.length}%`, transform: `translateX(${Math.max(marked, 0) * 100}%)`, opacity: marked < 0 ? 0 : 1 }}
        >
          <span className="mt-[3px] h-[30px] w-14 rounded-full bg-(--menu-mark)" />
        </span>
      </span>
      {TABS.map((t, i) => {
        const on = i === marked;
        return (
          <Link
            key={t.href}
            href={i === 0 ? view : t.href}
            prefetch
            onClick={(e) => {
              if (i !== here || further || e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              if (!refreshNow()) window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onNavigate={() => {
              if (on && !further) return;
              play(t.href === "/passport" ? "page" : "tick");
              menuPicked();
              setGoing({ from: path, to: i });
            }}
            aria-current={i === here ? "page" : undefined}
            className={`relative flex min-h-[54px] flex-1 flex-col items-center justify-center gap-[3px] text-[13px] ${on ? "font-bold" : "font-medium text-(--menu-muted)"}`}
            style={on ? { color: "var(--tab-on)" } : undefined}
          >
            <Icon name={t.icon} size={24} weight={on ? 2.2 : 1.8} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

function LiveTabs() {
  return <Tabs path={usePathname()} />;
}

/** Pages made ahead of time don't know their own address, so they start with no tab marked. */
export function TabBar() {
  return (
    <Suspense fallback={<Tabs path={null} />}>
      <LiveTabs />
    </Suspense>
  );
}
