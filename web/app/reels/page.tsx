import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { PageSlide } from "@/components/page-slide";
import { Reels } from "@/components/reels";
import { getCards } from "@/lib/stories";

export const metadata: Metadata = { title: "Reels" };

/** Made ahead of time, so the page slides in already filled. If the database can't be reached the
 * result lasts a second, which keeps it out of the ready-made page and lets the next visit retry. */
async function firstCards() {
  "use cache";
  try {
    const cards = await getCards({}, 12);
    cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
    return cards;
  } catch {
    cacheLife("seconds");
    return null;
  }
}

async function FirstReels() {
  const first = await firstCards();
  if (!first) throw new Error("The stories could not be loaded.");
  return <Reels first={first} />;
}

export default function ReelsPage() {
  return (
    <PageSlide>
      <main className="h-[calc(100dvh-var(--tabs))] overflow-hidden">
      <h1 className="sr-only">Stories, one at a time</h1>
      <Suspense
        fallback={
          <div role="status" className="flex h-full flex-col">
            <span className="sr-only">Loading stories</span>
            <div className="bone h-[56%] rounded-none" />
            <div className="flex flex-col gap-3 p-5">
              <div className="bone h-4 w-2/5" />
              <div className="bone h-8 w-11/12" />
              <div className="bone h-8 w-3/5" />
            </div>
          </div>
        }
      >
        <FirstReels />
      </Suspense>
    </main>
    </PageSlide>
  );
}
