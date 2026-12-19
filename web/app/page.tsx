import { Suspense } from "react";
import { AccountButton } from "@/components/account-button";
import { PageHeader } from "@/components/page-header";
import { PageSlide } from "@/components/page-slide";
import { PullRefresh } from "@/components/pull-refresh";
import { FeedSkeleton } from "@/components/story-bits";
import { TopicPager } from "@/components/topic-pager";
import { ViewSwitch } from "@/components/view-switch";
import { asPlaces, asTopics, feedHref } from "@/lib/present";
import { getCards } from "@/lib/stories";

async function FirstTopic({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const q = await searchParams;
  const filters = { topics: asTopics(q.topic), places: asPlaces(q.place) };
  return <TopicPager query={feedHref(filters).slice(2)} feed={await getCards(filters, 20)} />;
}

export default function Discover({ searchParams }: PageProps<"/">) {
  return (
    <PageSlide>
      <PullRefresh>
        <PageHeader
          title="Discover"
          line="Hopeful stories, followed to the end."
          tall
          aside={
            <div className="flex gap-2">
              <AccountButton />
              <ViewSwitch view="/" />
            </div>
          }
        />
        <Suspense
          fallback={
            <main className="px-4 pt-[72px] pb-6">
              <FeedSkeleton />
            </main>
          }
        >
          <FirstTopic searchParams={searchParams} />
        </Suspense>
      </PullRefresh>
    </PageSlide>
  );
}
