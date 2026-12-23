import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackButton } from "@/components/back-button";
import { HomeLogo } from "@/components/home-logo";
import { PageSlide } from "@/components/page-slide";
import { StoryBody, StoryOpened } from "@/components/story-body";
import { blurb, clock, paragraphs } from "@/lib/present";
import { getStory, type StoryPage } from "@/lib/stories";

type Props = PageProps<"/story/[id]">;

async function storyFrom(params: Props["params"]) {
  const { id } = await params;
  return /^\d{1,12}$/.test(id) ? getStory(Number(id)) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const story = await storyFrom(params).catch(() => null);
  if (!story) return { title: "Story" };
  // In our own words where there are any.
  const [ours] = paragraphs(story.context);
  const description = (ours ? blurb(ours, story.title) : (story.description ?? story.articles[0].description)) ?? undefined;
  return { title: story.title, description, openGraph: { siteName: "Goody", type: "article", title: story.title, description } };
}

async function Body({ story }: { story: StoryPage }) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  return <StoryBody story={story} now={clock()} />;
}

async function Live({ params }: Pick<Props, "params">) {
  const story = await storyFrom(params);
  if (!story) notFound();
  return (
    <>
      <StoryOpened story={story} />
      <Body story={story} />
    </>
  );
}

function Loading() {
  return (
    <div role="status">
      <span className="sr-only">Loading the story</span>
      <div className="bone h-[300px] rounded-none tablet:h-[min(380px,42dvh)]" />
      <div className="flex flex-col gap-3 px-4 pt-5">
        <div className="bone h-4 w-2/5" />
        <div className="bone h-8 w-11/12" />
        <div className="bone h-8 w-3/5" />
        <div className="bone h-20 w-full" />
      </div>
    </div>
  );
}

export default function StoryRoute({ params }: Props) {
  return (
    <PageSlide>
    <div className="relative">
      <header>
        <BackButton />
        <div className="absolute top-4 left-[72px] z-[2] tablet:hidden">
          <HomeLogo small />
        </div>
      </header>
      <Suspense fallback={<Loading />}>
        <Live params={params} />
      </Suspense>
    </div>
    </PageSlide>
  );
}
