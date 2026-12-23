import { isLiving } from "@/lib/living";
import { kindOf } from "@/lib/mix";
import { isCompleted, outletName, paragraphs, safeUrl, standingOf, timeAgo, toldAt } from "@/lib/present";
import type { Article, StoryPage } from "@/lib/stories";
import { Art } from "./art";
import { FollowCount } from "./follow-count";
import { Icon } from "./icons";
import { LivingArt } from "./living";
import { BellButton } from "./notify";
import { Opened } from "./opened";
import { ShareButton } from "./share-button";
import { Completed, StoryAction } from "./story-action";
import { Meta, Track } from "./story-bits";

type Step = { key: string; when: string; title: string; text: string | null; sources: Article[] };

/** The report a step opens. */
const linkOf = (s: Step) => s.sources.map((a) => safeUrl(a.url)).find((url) => url !== null);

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
        when: toldAt(sources) ?? u.created_at,
        title: u.update_text,
        text: sources[0]?.description ?? null,
        sources,
      };
    });
  return [
    ...updates,
    {
      key: "first",
      when: first.published_at ?? story.first_seen_at,
      title: updates.length ? first.title : "The first report",
      text: updates.length ? first.description : null,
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

/** A whole story: its page, or what stands beside the list on a wide screen. */
export function StoryBody({ story, now, beside = false }: { story: StoryPage; now: number; beside?: boolean }) {
  const Main = beside ? "div" : "main";
  const Title = beside ? "h2" : "h1";
  const text = story.description ?? story.articles.find((a) => a.description)?.description;
  const more = paragraphs(story.context);
  const standing = standingOf(story);
  const whole = isCompleted(story);
  const steps = stepsOf(story);
  const sources = [...story.articles].sort((a, b) => published(b) - published(a));
  return (
    <Main>
    <article className="@container">
      <div className="relative">
        {isLiving(story.picture) ? (
          <LivingArt key={story.id} name={story.picture} story={story.id} className="art-top h-[300px] tablet:h-[min(380px,42dvh)]" />
        ) : (
          <Art name={story.picture} className="art-top h-[300px] tablet:h-[min(380px,42dvh)]" eager />
        )}
        <div className="absolute inset-x-4 top-4 z-[1] flex justify-end">
          <ShareButton title={story.title} path={beside ? `/story/${story.id}` : undefined} />
        </div>
      </div>
      {/* With room for two columns, the second has where the story stands and its sources. */}
      <div className="mx-auto flex flex-col gap-[26px] px-4 pt-5 pb-7 @min-[600px]:max-w-[820px] @min-[600px]:px-11 @min-[600px]:pt-7 @min-[600px]:pb-12 @min-[1000px]:grid @min-[1000px]:max-w-[1240px] @min-[1000px]:grid-cols-[minmax(0,1fr)_370px] @min-[1000px]:items-start @min-[1000px]:gap-x-14">
        <div className="contents @min-[1000px]:flex @min-[1000px]:flex-col @min-[1000px]:gap-9">
          <div className="order-1 flex flex-col gap-3">
            <Meta story={story} />
            <Title className="text-[30px] leading-[1.14] [overflow-wrap:anywhere] @min-[600px]:text-[36px]">{story.title}</Title>
            {text && <p className="text-base leading-[1.45] text-muted @min-[600px]:text-lg">{text}</p>}
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <StoryAction story={story} lead large />
              <BellButton id={story.id} title={story.title} />
              {whole ? <Completed large /> : <FollowCount id={story.id} known={story.follower_count + (story.device_follower_count ?? 0)} ask className="text-sm text-muted empty:hidden" />}
            </div>
          </div>
          {more.length > 0 && (
            <section className="order-2 flex flex-col gap-3">
              <h2 className="text-[22px] leading-[1.25]">The story so far</h2>
              {more.map((p) => (
                <p key={p} className="text-[17px] leading-[1.55]">
                  {p}
                </p>
              ))}
              <p className="text-[13px] text-muted">Summarized with AI from the reports linked below.</p>
            </section>
          )}
          <section className="order-4 flex flex-col gap-4">
            <h2 className="text-[22px] leading-[1.25]">How it unfolded</h2>
            <ol>
              {steps.map((s, i) => {
                const last = i === steps.length - 1;
                const url = linkOf(s);
                return (
                  <li key={s.key} className="flex gap-3.5">
                    <span aria-hidden="true" className="flex w-[18px] flex-none flex-col items-center">
                      <span
                        className={`flex-none rounded-full ${i ? "mt-1 size-3 bg-go" : "mt-px size-[18px] border-2 border-ink bg-sun"}`}
                      />
                      {!last && <span className="mt-1 w-[3px] flex-1 rounded-sm bg-line" />}
                    </span>
                    <div className={`group relative flex min-w-0 flex-1 flex-col gap-1 ${last ? "" : "pb-[22px]"}`}>
                      <p className="text-[13px] text-muted">{timeAgo(s.when, now)}</p>
                      <h3 className="text-[17px] leading-[1.25]">
                        {url ? (
                          // It covers the whole step.
                          <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-start justify-between gap-3 underline-offset-[3px] group-hover:underline after:absolute after:inset-0">
                            <span className="min-w-0 [overflow-wrap:anywhere]">{s.title}</span>
                            <span className="text-muted">
                              <Icon name="out" size={20} />
                            </span>
                            <span className="sr-only">(opens in a new tab)</span>
                          </a>
                        ) : (
                          s.title
                        )}
                      </h3>
                      {s.text && <p className="text-[15px] leading-[1.45] text-muted">{s.text}</p>}
                      <p className="text-sm text-muted">{s.sources.map((a) => outletName(a.outlet)).join(", ")}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
        <div className="contents @min-[1000px]:flex @min-[1000px]:flex-col @min-[1000px]:gap-8">
          <section className="card order-3 flex flex-col gap-4 p-4">
            <h2 className="text-lg leading-[1.25]">Where it stands: {standing.name}</h2>
            <Track status={story.status} complete={story.complete} />
            <p className="text-sm leading-[1.45] text-muted">{standing.note}</p>
            {!whole && story.watch_for && ["new", "developing", "quiet"].includes(story.status) && (
              <p className="text-[15px] leading-[1.45]">
                <span className="font-semibold">Watching for: </span>
                {story.watch_for} <span className="text-[13px] text-muted">(Written with AI.)</span>
              </p>
            )}
          </section>
          <section className="order-5 flex flex-col gap-2.5">
            <h2 className="text-[22px] leading-[1.25]">
              {sources.length === 1 ? "Read the full story" : "Read the full stories"}
            </h2>
            <div>
              {sources.map((a) => (
                <Source key={a.id} article={a} now={now} />
              ))}
            </div>
          </section>
        </div>
      </div>
    </article>
    </Main>
  );
}

/** Tells the rest of Goody that the reader has opened this story. */
export function StoryOpened({ story }: { story: StoryPage }) {
  return <Opened id={story.id} kind={kindOf(story.title)} topic={story.category} country={story.country} />;
}
