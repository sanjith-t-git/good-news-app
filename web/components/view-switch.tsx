"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { chooseLook, useLook, useWide, type Look } from "@/lib/layout";
import { play } from "@/lib/sound";
import { Icon } from "./icons";
import { menuPicked } from "./page-slide";

export type View = "/" | "/reels";

/** Turns Discover between its two views. On a phone or a small tablet they are the list and Reels, and on
 * a wide screen cards in columns, and a list with the open story beside it. */
export function ViewSwitch({ view }: { view: View }) {
  // The yellow mark moves on the tap itself, without waiting for the other view.
  const router = useRouter();
  const [picked, setPicked] = useState<View>(view);
  const look = useLook() ?? "grid";
  useLayoutEffect(() => () => setPicked(view), [view]);
  // Reels is for smaller screens. An address or a turned tablet can still end up there.
  const wide = useWide();
  useEffect(() => {
    if (wide && view === "/reels") router.replace(`/${location.search}`);
  }, [wide, view, router]);

  const item = (href: View, label: string, icon: React.ReactNode, own?: Look) => {
    const here = href === view && (!own || own === look);
    const marked = href === picked && (!own || own === look);
    return (
      <Link
        href={href}
        aria-label={label}
        title={label}
        aria-current={here ? "page" : undefined}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          if (here) return e.preventDefault();
          play("tick");
          if (own) chooseLook(own);
          if (href === view) {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "instant" });
            return;
          }
          menuPicked();
          setPicked(href);
          // The chosen topic and place hold in the other view too.
          if (location.search) {
            e.preventDefault();
            router.push(href + location.search);
          }
        }}
        className={`relative w-(--seg) items-center justify-center rounded-full ${own === "list" ? "hidden wide:flex" : href === "/reels" ? "flex wide:hidden" : "flex"} ${marked ? "text-on-sun" : ""}`}
      >
        {icon}
      </Link>
    );
  };

  const at = picked === "/reels" || look === "list" ? 1 : 0;
  return (
    <nav
      aria-label="View"
      className="view-switch relative flex h-[46px] flex-none rounded-full bg-head p-[3px] text-head-ink"
      style={{ border: "var(--chip-border)", "--at": at } as CSSProperties}
    >
      <span aria-hidden="true" className="tab-mark view-mark absolute inset-y-[3px] left-[3px] w-(--seg) rounded-full bg-sun" />
      {item(
        "/",
        "Stories",
        <>
          <span className="wide:hidden">
            <Icon name="list" size={21} weight={1.8} />
          </span>
          <span className="hidden wide:block">
            <Icon name="grid" size={21} weight={1.8} />
          </span>
        </>,
        "grid",
      )}
      {item("/", "List beside the story", <Icon name="beside" size={21} weight={1.8} />, "list")}
      {item("/reels", "Reels", <Icon name="reels" size={21} weight={1.8} />)}
    </nav>
  );
}
