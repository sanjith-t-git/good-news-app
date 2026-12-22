"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useBeside } from "@/lib/beside";
import { used } from "@/lib/count";
import { useLook } from "@/lib/layout";
import type { StoryPage } from "@/lib/stories";
import { StoryBody, StoryOpened } from "./story-body";
import { Notice } from "./story-bits";

type Got = { story: StoryPage; now: number };

/** The open story, to the right of the list. Only there on a wide screen, in that view. */
export function Beside() {
  const look = useLook();
  return (
    <section aria-label="The open story" className="beside">
      {look === "list" && <Open />}
    </section>
  );
}

function Open() {
  const { id, picked } = useBeside();
  const [got, setGot] = useState<Record<number, Got | "failed">>({});
  const [tries, setTries] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const here = id === null ? undefined : got[id];
  const wanted = id !== null && !here;
  // The story before stays until the next one is here, so there is never an empty page in between.
  const [last, setLast] = useState<number | null>(null);
  if (id !== null && here && here !== "failed" && last !== id) setLast(id);
  const drawn = here ? id : last;
  const story = drawn === null ? undefined : got[drawn];

  useEffect(() => {
    if (!wanted) return;
    let left = false;
    fetch(`/api/stories?story=${id}`, { signal: AbortSignal.timeout(10_000) })
      .then((res) => (res.ok ? (res.json() as Promise<Got>) : Promise.reject(new Error(String(res.status)))))
      .then(
        (one) => setGot((all) => ({ ...all, [id]: one })),
        () => !left && setGot((all) => ({ ...all, [id]: "failed" })),
      );
    return () => {
      left = true;
    };
  }, [wanted, id, tries]);

  useEffect(() => {
    if (picked) used("story");
  }, [id, picked]);
  useLayoutEffect(() => {
    box.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [drawn]);

  return (
    <div ref={box} className="beside-in">
      <p role="status" className="sr-only">
        {picked && here && here !== "failed" ? `Opened: ${here.story.title}` : ""}
      </p>
      {here === "failed" ? (
        <div className="p-11">
          <Notice title="We couldn't load this story">
            <p className="text-sm leading-[1.45]">Check your connection, then try again.</p>
            <button
              type="button"
              className="btn btn-sun"
              onClick={() => {
                setGot((all) => Object.fromEntries(Object.entries(all).filter(([k]) => Number(k) !== id)));
                setTries((n) => n + 1);
              }}
            >
              Try again
            </button>
          </Notice>
        </div>
      ) : story && story !== "failed" ? (
        <div key={drawn} className="beside-story" data-waiting={wanted || undefined}>
          {/* The first story opened by itself, so it doesn't count as read. */}
          {picked && drawn === id && <StoryOpened story={story.story} />}
          <StoryBody story={story.story} now={story.now} beside />
        </div>
      ) : (
        <div role="status">
          <span className="sr-only">Loading the story</span>
          <div className="bone h-[min(380px,42dvh)] rounded-none" />
          <div className="mx-auto flex max-w-[820px] flex-col gap-3.5 px-11 pt-7">
            <div className="bone h-4 w-2/5" />
            <div className="bone h-9 w-11/12" />
            <div className="bone h-9 w-3/5" />
            <div className="bone h-16 w-full" />
          </div>
        </div>
      )}
    </div>
  );
}
