import { Suspense } from "react";
import { BellLink } from "@/components/bell-link";
import { Beside } from "@/components/beside";
import { FilterPicker } from "@/components/filter-picker";
import { PageHeader } from "@/components/page-header";
import { PageSlide } from "@/components/page-slide";
import { PullRefresh } from "@/components/pull-refresh";
import { FeedSkeleton } from "@/components/story-bits";
import { TopicPager } from "@/components/topic-pager";
import { ViewSwitch } from "@/components/view-switch";
import { asPlaces, asSort, asTopics, feedHref, STORIES_AT_ONCE } from "@/lib/present";
import { getCards } from "@/lib/stories";

async function FirstTopic({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const q = await searchParams;
  const filters = { topics: asTopics(q.topic), places: asPlaces(q.place), sort: asSort(q.sort) };
  return <TopicPager query={feedHref(filters).slice(2)} feed={await getCards(filters, STORIES_AT_ONCE)} />;
}

export default function Discover({ searchParams }: PageProps<"/">) {
  return (
    <PageSlide>
      <div className="discover">
        <div className="discover-list">
          <PullRefresh>
            <PageHeader
              title="Discover"
              line="Hopeful stories, followed to the end."
              tall
              aside={
                <div className="flex gap-2">
                  <BellLink />
                  <div className="only-beside">
                    <FilterPicker at="/" />
                  </div>
                  <ViewSwitch view="/" />
                </div>
              }
            />
            <Suspense
              fallback={
                <main className="feed-page pt-[72px]">
                  <FeedSkeleton />
                </main>
              }
            >
              <FirstTopic searchParams={searchParams} />
            </Suspense>
          </PullRefresh>
        </div>
        <Beside />
      </div>
    </PageSlide>
  );
}
