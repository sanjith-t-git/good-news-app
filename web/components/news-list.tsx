"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFollows } from "@/lib/follows";
import { loadNews, readNews, useNews, useUnread } from "@/lib/news";
import { timeAgo } from "@/lib/present";
import { Art } from "./art";
import { FeedSkeleton, Notice } from "./story-bits";

/** Says that something new waits in Notifications. Whoever can't see it is told by the link's name. */
export function RedDot({ className = "" }: { className?: string }) {
  return useUnread() > 0 ? <span aria-hidden="true" className={`red-dot ${className}`} /> : null;
}

/** Everything that happened in the followed stories, latest first. */
export function NewsList() {
  const follows = useFollows();
  const news = useNews();
  // What was new when the page opened stays marked for as long as it is open.
  const [fresh, setFresh] = useState<ReadonlySet<number>>(new Set());
  if (news && [...news.unread].some((id) => !fresh.has(id))) setFresh(new Set([...fresh, ...news.unread]));
  useEffect(() => {
    if (news?.unread.size) readNews();
  }, [news]);

  if (follows?.length === 0) {
    return (
      <Notice title="No updates yet">
        <p className="text-sm leading-[1.45]">Follow a story, and what happens next in it will show up here.</p>
        <Link href="/" className="btn btn-sun">
          Find a story
        </Link>
      </Notice>
    );
  }
  if (!news || !follows) return <FeedSkeleton />;
  if (news.failed && !news.list.length) {
    return (
      <Notice title="We couldn't load your updates">
        <p className="text-sm leading-[1.45]">Check your connection, then try again.</p>
        <button type="button" onClick={() => void loadNews()} className="btn btn-sun">
          Try again
        </button>
      </Notice>
    );
  }
  if (!news.list.length) {
    return (
      <Notice title="No updates yet">
        <p className="text-sm leading-[1.45]">When something happens in a story you follow, it will show up here.</p>
        <Link href="/following" className="btn btn-ghost">
          See your stories
        </Link>
      </Notice>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {news.list.map((n) => (
        <li key={n.id} className="card relative flex gap-[13px] p-3.5">
          <Art name={n.picture} className="art-thumb size-[64px] flex-none" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="flex items-center gap-2 text-[13px] text-muted">
              {fresh.has(n.id) && (
                <span className="flex items-center gap-1.5 font-semibold text-ink">
                  <span aria-hidden="true" className="red-dot static" />
                  New
                </span>
              )}
              {timeAgo(n.at, news.now)}
            </p>
            <h3 className="text-[16px] leading-[1.3] [overflow-wrap:anywhere]">
              <Link href={`/story/${n.story}`} className="after:absolute after:inset-0">
                {n.text}
              </Link>
            </h3>
            {n.title !== n.text && <p className="line-clamp-2 text-[13px] leading-[1.4] text-muted">In: {n.title}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
