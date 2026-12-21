import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Art } from "@/components/art";
import { BackButton } from "@/components/back-button";
import { Icon } from "@/components/icons";
import { HomeLogo } from "@/components/home-logo";
import { BellButton } from "@/components/notify";
import { Opened } from "@/components/opened";
import { PageSlide } from "@/components/page-slide";
import { ShareButton } from "@/components/share-button";
import { Completed, StoryAction } from "@/components/story-action";
import { Meta, Track } from "@/components/story-bits";
import { kindOf } from "@/lib/mix";
import { blurb, clock, followers, isCompleted, outletName, paragraphs, safeUrl, standingOf, timeAgo } from "@/lib/present";
import { getStory, type Article, type StoryPage } from "@/lib/stories";

type Props = PageProps<"/story/[id]">;

async function storyFrom(params: Props["params"]) {
  const { id } = await params;
  return /^\d{1,12}$/.test(id) ? getStory(Number(id)) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const story = await storyFrom(params).catch(() => null);
  if (!story) return { title: "Story" };
  const description = blurb(story.description ?? story.articles[0].description, story.title) ?? undefined;
  return { title: story.title, description, openGraph: { title: story.title, description } };
}

type Step = { key: string; when: string; title: string; text: string | null; sources: Article[] };

const published = (a: Article) => Date.parse(a.published_at ?? "") || 0;

/** Every update, newest first, ending with the report that started the story. */
function stepsOf(story: StoryPage): Step[] {
  const first = [...story.articles].sort((a, b) => published(a) - published(b))[0];
  const updates = [...story.story_updates]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((u) => {
      const sources = story.articles.filter((a) => u.article_ids.includes(a.id));
      return {
        key: `u${u.id}`,
        when: u.created_at,
        title: u.update_text,
        text: blurb(sources[0]?.description ?? null, sources[0]?.title ?? ""),
        sources,
      };
    });
  return [
    ...updates,
    {
      key: "first",
      when: first.published_at ?? story.first_seen_at,
      title: updates.length ? first.title : "The first report",
      text: updates.length ? blurb(first.description, first.title) : null,
      sources: [first],
    },
  ];
}

function Source({ article, now }: { article: Article; now: number }) {
  const url = safeUrl(article.url);
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] leading-[1.35] font-semibold">{article.title}</span>
        <span className="text-[13px] text-muted">
          {[outletName(article.outlet), timeAgo(article.published_at, now)].filter(Boolean).join(", ")}
        </span>
      </span>
      {url && (
        <span className="text-muted">
          <Icon name="out" size={20} />
        </span>
      )}
    </>
  );
  const row = "flex min-h-11 items-center gap-3 border-t-[1.5px] border-line py-[13px]";
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className={row}>
      {body}
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  ) : (
    <div className={row}>{body}</div>
  );
}

async function Body({ story }: { story: StoryPage }) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  const now = clock();
  const text = blurb(story.description ?? story.articles.find((a) => a.description)?.description ?? null, story.title, 320);
  const more = paragraphs(story.context);
  const count = followers(story.follower_count);
  const standing = standingOf(story);
  const whole = isCompleted(story);
  const steps = stepsOf(story);
  const sources = [...story.articles].sort((a, b) => published(b) - published(a));
  return (
    <>
      <div className="relative">
        <Art name={story.picture} className="art-top h-[300px]" eager />
        <div className="absolute inset-x-4 top-4 z-[1] flex justify-end">
          <ShareButton title={story.title} />
        </div>
      </div>
      <main className="flex flex-col gap-[26px] px-4 pt-5 pb-7">
        <div className="flex flex-col gap-3">
          <Meta story={story} />
          <h1 className="text-[30px] leading-[1.14] [overflow-wrap:anywhere]">{story.title}</h1>
          {text && <p className="text-base leading-[1.45] text-muted">{text}</p>}
          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <StoryAction story={story} lead large />
            <BellButton id={story.id} title={story.title} />
            {whole ? <Completed large /> : count && <p className="text-sm text-muted">{count}</p>}
          </div>
        </div>
        {more.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-[22px] leading-[1.25]">The story so far</h2>
            {more.map((p) => (
              <p key={p} className="text-[17px] leading-[1.55]">
                {p}
              </p>
            ))}
            <p className="text-[13px] text-muted">Summarized automatically from the reports linked below.</p>
          </section>
        )}
        <section className="card flex flex-col gap-4 p-4">
          <h2 className="text-lg leading-[1.25]">Where it stands: {standing.name}</h2>
          <Track status={story.status} complete={story.complete} />
          <p className="text-sm leading-[1.45] text-muted">{standing.note}</p>
          {!whole && story.watch_for && ["new", "developing", "quiet"].includes(story.status) && (
            <p className="text-[15px] leading-[1.45]">
              <span className="font-semibold">Watching for: </span>
              {story.watch_for}
            </p>
          )}
        </section>
        <section className="flex flex-col gap-4">
          <h2 className="text-[22px] leading-[1.25]">How it unfolded</h2>
          <ol>
            {steps.map((s, i) => {
              const last = i === steps.length - 1;
              return (
                <li key={s.key} className="flex gap-3.5">
                  <span aria-hidden="true" className="flex w-[18px] flex-none flex-col items-center">
                    <span
                      className={`flex-none rounded-full ${i ? "mt-1 size-3 bg-go" : "mt-px size-[18px] border-2 border-ink bg-sun"}`}
                    />
                    {!last && <span className="mt-1 w-[3px] flex-1 rounded-sm bg-line" />}
                  </span>
                  <div className={`flex min-w-0 flex-1 flex-col gap-1 ${last ? "" : "pb-[22px]"}`}>
                    <p className="text-[13px] text-muted">{timeAgo(s.when, now)}</p>
                    <h3 className="text-[17px] leading-[1.25]">{s.title}</h3>
                    {s.text && <p className="text-[15px] leading-[1.45] text-muted">{s.text}</p>}
                    <p className="text-sm text-muted">{s.sources.map((a) => outletName(a.outlet)).join(", ")}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
        <section className="flex flex-col gap-2.5">
          <h2 className="text-[22px] leading-[1.25]">
            {sources.length === 1 ? "Read the full story" : "Read the full stories"}
          </h2>
          <div>
            {sources.map((a) => (
              <Source key={a.id} article={a} now={now} />
            ))}
          </div>
        </section>
      </main>
    </>
  );
}

async function Live({ params }: Pick<Props, "params">) {
  const story = await storyFrom(params);
  if (!story) notFound();
  return (
    <>
      <Opened id={story.id} kind={kindOf(story.title)} topic={story.category} country={story.country} />
      <Body story={story} />
    </>
  );
}

function Loading() {
  return (
    <div role="status">
      <span className="sr-only">Loading the story</span>
      <div className="bone h-[300px] rounded-none" />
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
      <BackButton />
      <div className="absolute top-4 left-[72px] z-[2]">
        <HomeLogo small />
      </div>
      <Suspense fallback={<Loading />}>
        <Live params={params} />
      </Suspense>
    </div>
    </PageSlide>
  );
}
