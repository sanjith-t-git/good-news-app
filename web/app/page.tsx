import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { PageSlide } from "@/components/page-slide";
import { FeedSkeleton } from "@/components/story-bits";
import { TopicPager } from "@/components/topic-pager";
import { asPlace, asTopic, feedHref } from "@/lib/present";
import { getCards } from "@/lib/stories";

async function FirstTopic({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const q = await searchParams;
  const filters = { topic: asTopic(q.topic), place: asPlace(q.place) };
  return <TopicPager query={feedHref(filters).slice(2)} feed={await getCards(filters, 20)} />;
}

export default function Discover({ searchParams }: PageProps<"/">) {
  return (
    <PageSlide>
      <PageHeader title="Discover" line="Hopeful stories, followed to the end." tall />
      <Suspense
        fallback={
          <main className="px-4 pt-[72px] pb-6">
            <FeedSkeleton />
          </main>
        }
      >
        <FirstTopic searchParams={searchParams} />
      </Suspense>
    </PageSlide>
  );
}
