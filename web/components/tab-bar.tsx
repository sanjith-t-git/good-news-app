"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ComponentProps, type CSSProperties } from "react";
import { HOUSE_OPEN } from "@/lib/house-open";
import { useUnread } from "@/lib/news";
import { play } from "@/lib/sound";
import { HomeLogo } from "./home-logo";
import { Icon } from "./icons";
import { RedDot } from "./news-list";
import { menuPicked } from "./page-slide";
import { refreshNow } from "./pull-refresh";
import { Trees } from "./treeline";

type Tab = { href: string; label: string; icon: ComponentProps<typeof Icon>["name"] };
const DISCOVER: Tab = { href: "/", label: "Discover", icon: "compass" };
const FOLLOWING: Tab = { href: "/following", label: "Following", icon: "mark" };
const PASSPORT: Tab = { href: "/passport", label: "Passport", icon: "passport" };
const MORE: Tab[] = [
  DISCOVER,
  FOLLOWING,
  ...(HOUSE_OPEN
    ? ([
        { href: "/house", label: "Treehouse", icon: "house" },
        { href: "/house/jar", label: "Jar", icon: "jar" },
      ] as const)
    : []),
  PASSPORT,
];
const ACCOUNT: Tab = { href: "/account", label: "Account", icon: "person" };
/** On a phone the way to the jar and to the passport is in the treehouse. */
const FEW: Tab[] = [DISCOVER, FOLLOWING, HOUSE_OPEN ? { href: "/house", label: "House", icon: "house" } : PASSPORT, ACCOUNT];

/** The tab a page belongs to: the one that is the page itself, or the one that leads to it. */
function tabOf(tabs: Tab[], path: string | null) {
  if (path === "/reels" || path === "/notifications") return 0;
  if (path === "/passport" && !tabs.includes(PASSPORT)) return tabs.findIndex((t) => t.href === "/house");
  const same = tabs.findIndex((t) => t.href === path);
  return same < 0 ? tabs.findIndex((t) => t.href !== "/" && path?.startsWith(`${t.href}/`)) : same;
}

function Tabs({ path, big = false }: { path: string | null; big?: boolean }) {
  const tabs = big ? [...MORE, ACCOUNT] : FEW;
  const here = tabOf(tabs, path);
  const further = here >= 0 && path !== tabs[here].href && path !== "/reels"; // in a page inside a tab, which the tab leads out of
  // Discover opens in the view the reader last used.
  const [view, setView] = useState("/");
  if ((path === "/" || path === "/reels") && path !== view) setView(path);
  // The mark moves on the tap itself, without waiting for the next page.
  const [going, setGoing] = useState<{ from: string | null; to: number } | null>(null);
  if (going && going.from !== path) setGoing(null);
  const unread = useUnread() > 0;
  const marked = going?.from === path ? going.to : here;
  const link = (t: Tab, i: number) => {
    const on = i === marked;
    const dot = t === DISCOVER && !on; // there, the bell has it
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
          play(t.href === "/passport" ? "page" : t.href === "/house/jar" ? "jar" : "tick");
          menuPicked();
          setGoing({ from: path, to: i });
        }}
        aria-current={i === here ? "page" : undefined}
        className={`tab ${big && t === ACCOUNT ? "tab-account" : ""} ${on ? "font-bold text-(--tab-on)" : "font-medium text-(--menu-muted)"}`}
      >
        <span className="relative">
          <Icon name={t.icon} size={24} weight={on ? 2.2 : 1.8} />
          {dot && <RedDot className="-top-1 -right-1" />}
        </span>
        {t.label}
        {dot && unread && <span className="sr-only">with new notifications</span>}
      </Link>
    );
  };
  const shown = big ? MORE : FEW;
  return (
    <nav
      aria-label="Main"
      className={big ? "menu hidden tablet:flex" : "menu flex tablet:hidden"}
      style={{ "--at": Math.max(marked, 0), "--count": shown.length } as CSSProperties}
    >
      {big && (
        <>
          <div className="menu-logo">
            <HomeLogo />
          </div>
          <Trees className="menu-trees" id="menu-trees" />
        </>
      )}
      <div className="menu-tabs">
        <span aria-hidden="true" className="tab-mark menu-mark" style={{ opacity: marked < 0 || marked >= shown.length ? 0 : 1 }}>
          <span />
        </span>
        {shown.map(link)}
      </div>
      {big && link(ACCOUNT, MORE.length)}
    </nav>
  );
}

function LiveTabs({ big }: { big?: boolean }) {
  return <Tabs path={usePathname()} big={big} />;
}

/** At the bottom, or on a wide screen at the side. Pages made ahead of time don't know their own
 * address, so they start with no tab marked. */
export function Menu() {
  return [false, true].map((big) => (
    <Suspense key={String(big)} fallback={<Tabs path={null} big={big} />}>
      <LiveTabs big={big} />
    </Suspense>
  ));
}
