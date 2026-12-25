// Reads stories from the database's public REST API. Row level security decides what a visitor
// may see, so this uses the publishable key and nothing else.

import { cacheLife } from "next/cache";
import { kindOf, mix, type Trait } from "./mix";
import { blurb, dealPictures, paragraphs, regionLabel, toldAt, type Picks, type Picture, type Pictured, type Sort } from "./present";
import type { StoryCategory, StoryStatus, WorldRegion } from "./taxonomy";

export type Article = {
  id: number;
  url: string;
  title: string;
  outlet: string;
  description: string | null;
  published_at: string | null;
  feel_good_score: number | null;
};

export type StoryUpdate = {
  id: number;
  article_ids: number[];
  update_text: string;
  created_at: string;
};

export type Story = {
  id: number;
  title: string;
  description: string | null;
  category: StoryCategory | null;
  country: string | null;
  region: WorldRegion | null;
  status: StoryStatus;
  /** Judged by the reviewer: true when the first report is the whole story and there is nothing
   * to follow, false when something is still to happen, null until judged. */
  complete: boolean | null;
  /** For an open story, what to watch for. */
  watch_for: string | null;
  /** Followers with an account, and without one. */
  follower_count: number;
  device_follower_count: number;
  /** When Goody saved it, and when it last moved. For putting stories in order, not for showing. */
  first_seen_at: string;
  last_update_at: string;
  articles: Article[];
};

/** `context` is a few paragraphs of our own words, split by blank lines. Many stories have none. */
export type StoryPage = Story & { context: string | null; story_updates: StoryUpdate[]; picture: Picture };
/** A place is a world region or a two-letter country code. */

/** What a card needs, and nothing more, so lists stay small on a phone. */
export type Card = Pick<
  Story,
  "id" | "title" | "category" | "country" | "status" | "complete"
> & {
  /** When the news came out. */
  at: string;
  /** Everyone, with an account or without. */
  followers: number;
  text: string | null; outlet: string; sources: number; picture: Picture };
/** `order` lists every story's id, so a reader's unseen stories can be put first on their device. */
export type Feed = {
  cards: Card[];
  order: number[];
  /** What each story is about, so similar ones stay apart in the reader's own order too. */
  traits: Record<number, Trait>;
  /** Set when the reader asked for this order, so that it stays as it is. */
  sort?: Sort;
  total: number;
  now: number;
};

/** Of the outlets' own words, visitors may read one sentence. The database keeps the rest to itself. */
const WORDS = "description:opening";
const ARTICLE = `id,url,title,outlet,${WORDS},published_at,feel_good_score`;
const STORY = `id,title,${WORDS},category,country,region,status,complete,watch_for,follower_count,device_follower_count,first_seen_at,last_update_at,articles(${ARTICLE})`;
/** What putting stories in order needs. Every story is read for that, so it leaves out the texts. */
const LISTED = "id,title,category,country,region,status,complete,follower_count,device_follower_count,first_seen_at,last_update_at,articles(id,outlet,feel_good_score,published_at),story_updates(article_ids,created_at)";
export type Listed = Pick<
  Story,
  "id" | "title" | "category" | "country" | "region" | "status" | "complete" | "first_seen_at" | "last_update_at"
> & { articles: Pick<Article, "outlet" | "feel_good_score">[] };
type Sortable = Omit<Listed, "articles"> &
  Pick<Story, "follower_count" | "device_follower_count"> &
  Pick<Dated, "story_updates"> & { articles: Pick<Article, "id" | "outlet" | "feel_good_score" | "published_at">[] };
/** Stories asked for at a time. The database never gives more than 1000 at once. */
const BATCH = 500;

export const followersOf = (s: Pick<Story, "follower_count" | "device_follower_count">) =>
  s.follower_count + (s.device_follower_count ?? 0);

/** From this moment the pipeline saved only feel-good stories and reviewed science and health
 * picks. Older stories were let in by a looser rule, so they must earn their place by score. */
const SCREENED_SINCE = Date.parse("2026-12-18T21:00:00Z");
const FEEL_GOOD_FLOOR = 0.85;

export const feelGood = (s: { articles: Pick<Article, "feel_good_score">[] }) =>
  Math.max(0, ...s.articles.map((a) => a.feel_good_score ?? 0));

export const belongs = (s: Pick<Listed, "articles" | "first_seen_at">) =>
  s.articles.length > 0 &&
  (Date.parse(s.first_seen_at) >= SCREENED_SINCE || feelGood(s) >= FEEL_GOOD_FLOOR);

const traitsOf = (stories: Listed[]): Feed["traits"] =>
  Object.fromEntries(
    stories.map((s) => [s.id, { kind: kindOf(s.title), topic: s.category, country: s.country }]),
  );

const DAY = 86_400_000;
const WAIT_DAYS = 14; // an open story without news for this long no longer goes ahead of others
/** Drives and collections: open until the last toy is in, but what follows is rarely reported. */
const DRIVES = new Set<string | null>(["gifts", "food", "money", "christmas"]);

/** How soon a story with something still to happen gets its turn, in days. Each further outlet
 * counts as a day newer, because stories that several report are the ones that get follow-ups.
 * A drive counts as two days older. */
const promise = (s: Listed) =>
  Date.parse(s.last_update_at) / DAY +
  Math.min(new Set(s.articles.map((a) => a.outlet)).size, 4) -
  (DRIVES.has(kindOf(s.title)) ? 2 : 0);

/** Stories worth following take every other place, as far as there are any. The rest are the newest
 * ones, whether complete or not looked at yet. Similar stories are spread out. The warmest of the
 * first few takes the large card. */
export function arrange<T extends Listed>(stories: T[]): T[] {
  const sorted = [...stories].sort(
    (a, b) => Date.parse(b.last_update_at) - Date.parse(a.last_update_at) || b.id - a.id,
  );
  if (!sorted.length) return [];
  const since = Date.parse(sorted[0].last_update_at) - WAIT_DAYS * DAY;
  const open = sorted
    .filter((s) => s.complete === false && s.status !== "resolved" && Date.parse(s.last_update_at) >= since)
    .sort((a, b) => promise(b) - promise(a));
  const first = open.length ? open.slice(0, 4) : sorted.slice(0, 8);
  const lead = first.reduce((best, s) => (feelGood(s) > feelGood(best) ? s : best));
  const ahead = open.filter((s) => s !== lead);
  const waiting = new Set(open);
  const rest = sorted.filter((s) => s !== lead && !waiting.has(s));
  const order = [lead.id];
  for (let i = 0; i < Math.max(ahead.length, rest.length); i++) {
    if (rest[i]) order.push(rest[i].id);
    if (ahead[i]) order.push(ahead[i].id);
  }
  const byId = new Map(sorted.map((s) => [s.id, s]));
  return mix(order, traitsOf(sorted)).map((id) => byId.get(id)!);
}

const COOLS_DAYS = 4; // a story counts half as much after this long
const FOLLOWER = 3; // one follower counts as much as this many more outlets

/** The newest news first, by the time on the cards. */
const byNews = (now: number) => (a: Sortable, b: Sortable) => toldTime(b, now) - toldTime(a, now) || b.id - a.id;
const toldTime = (s: Sortable, now: number) => Math.min(Date.parse(newsTime(s)), now);

/** How much is going on around a story: who follows it and how many outlets report it, less with every day
 * without news. Without the outlets, stories nobody follows yet would all be the same. */
const heat = (s: Sortable, now: number) =>
  (FOLLOWER * followersOf(s) + new Set(s.articles.map((a) => a.outlet)).size) *
  0.5 ** ((now - toldTime(s, now)) / DAY / COOLS_DAYS);

export function sortBy<T extends Sortable>(sort: Sort, stories: T[], now: number): T[] {
  const latest = [...stories].sort(byNews(now));
  return sort === "latest" ? latest : latest.sort((a, b) => heat(b, now) - heat(a, now));
}

async function read<T>(params: Record<string, string>): Promise<T[]> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) throw new Error("The story database is not set up.");
  const res = await fetch(`${base}/rest/v1/stories?${new URLSearchParams(params)}`, {
    headers: { apikey: key },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`The story database answered ${res.status}.`);
  return res.json();
}

/** Every story that belongs on the site. A story waits until the reviewer has written its
 * text, so that none looks empty. Its own page opens before that, for whoever has the link. */
async function getListed({ topics, places }: Pick<Picks, "topics" | "places">): Promise<Sortable[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  const params: Record<string, string> = {
    select: LISTED,
    context: "not.is.null",
    order: "last_update_at.desc,id.desc",
    limit: String(BATCH),
  };
  if (topics.length) params.category = `in.(${topics})`;
  if (places.length) {
    const regions = places.filter((p) => regionLabel(p));
    const countries = places.filter((p) => !regionLabel(p));
    params.or = `(${[
      regions.length && `region.in.(${regions})`,
      countries.length && `country.in.(${countries})`,
    ].filter(Boolean)})`;
  }
  // By id, because a story that moves up between two batches is given twice.
  const all = new Map<number, Sortable>();
  for (let from = 0, got = BATCH; got === BATCH; from += BATCH) {
    const rows = await read<Sortable>({ ...params, offset: String(from) });
    for (const s of rows) if (!all.has(s.id)) all.set(s.id, s);
    got = rows.length;
  }
  return [...all.values()].filter(belongs);
}

/** The same in Goody's own order. */
export const getFeed = async (where: Parameters<typeof getListed>[0]) => arrange(await getListed(where));

const BLOCK = 100; // ids dealt together, so a story keeps its picture when older ones leave the site

async function block(n: number): Promise<Pictured[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  const rows = await read<Story>({
    select: "id,title,category,first_seen_at,articles(feel_good_score)",
    and: `(id.gte.${n * BLOCK},id.lt.${(n + 1) * BLOCK})`,
    order: "id",
  });
  return rows
    .filter((s) => Math.floor(s.id / BLOCK) === n && belongs(s))
    .map(({ id, title, category }) => ({ id, title, category }));
}

/** The picture of each story. Stories with close ids arrived close together and share a page, so
 * they get different pictures while there are enough. */
async function picturesOf(stories: Pictured[]): Promise<Map<number, Picture>> {
  const all = new Map<number, Picture>();
  const blocks = Map.groupBy(stories, (s) => Math.floor(s.id / BLOCK));
  await Promise.all(
    [...blocks].map(async ([n, wanted]) => {
      // Without its neighbors a story still gets a suitable picture, only perhaps a common one.
      const near = await block(n).catch(() => []);
      const known = new Set(near.map((s) => s.id));
      const dealt = dealPictures([...near, ...wanted.filter((s) => !known.has(s.id))]);
      for (const s of wanted) all.set(s.id, dealt.get(s.id)!);
    }),
  );
  return all;
}

/** How much of the outlets' own words a story's page gets: a sentence each, or none when it
 * is told in ours. Cut here, so that no more than this ever leaves the server. */
export const sparing = <S extends Pick<StoryPage, "title" | "description" | "context" | "articles">>(s: S): S => {
  const some = (text: string | null, title: string) => (s.context?.trim() ? null : blurb(text, title));
  return {
    ...s,
    description: some(s.description, s.title),
    articles: s.articles.map((a) => ({ ...a, description: some(a.description, a.title) })),
  };
};

export async function getStory(id: number): Promise<StoryPage | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  const rows = await read<StoryPage>({
    select: `${STORY},context,story_updates(id,article_ids,update_text,created_at)`,
    id: `eq.${id}`,
  });
  const story = rows[0];
  if (!story?.articles.length) return null;
  return { ...sparing(story), picture: (await picturesOf([story])).get(id)! };
}

export async function getStories(ids: number[]): Promise<Card[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  if (!ids.length) return [];
  const rows = await read<Dated>({ select: `${STORY},context,story_updates(article_ids,created_at)`, id: `in.(${ids.join(",")})` });
  return toCards(rows.filter((s) => s.articles.length > 0));
}

type Dated = Story & { context?: string | null; story_updates?: Pick<StoryUpdate, "article_ids" | "created_at">[] };

/** The time of a story's latest news, by the articles' own clock and not by when Goody saved them. */
export function newsTime(s: Pick<Dated, "story_updates" | "last_update_at"> & { articles: Pick<Article, "id" | "published_at">[] }): string {
  const last = [...(s.story_updates ?? [])].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  return toldAt(last ? s.articles.filter((a) => last.article_ids.includes(a.id)) : s.articles) ?? last?.created_at ?? s.last_update_at;
}

/** One thing that happened in a story. */
export type News = { id: number; story: number; title: string; text: string; at: string; picture: Picture };
const MOST_NEWS = 50;

/** What happened lately in these stories, latest first. */
export async function getNews(ids: number[]): Promise<News[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  if (!ids.length) return [];
  const rows = await read<Pictured & { articles: Pick<Article, "id" | "published_at">[]; story_updates: StoryUpdate[] }>({
    select: "id,title,category,articles(id,published_at),story_updates(id,article_ids,update_text,created_at)",
    id: `in.(${ids.join(",")})`,
  });
  const latest = rows
    .flatMap((s) => s.story_updates.map((u) => ({ s, u })))
    .sort((a, b) => Date.parse(b.u.created_at) - Date.parse(a.u.created_at))
    .slice(0, MOST_NEWS);
  const pictures = await picturesOf([...new Set(latest.map(({ s }) => s))]);
  return latest.map(({ s, u }) => ({
    id: u.id,
    story: s.id,
    title: s.title,
    text: u.update_text,
    at: toldAt(s.articles.filter((a) => u.article_ids.includes(a.id))) ?? u.created_at,
    picture: pictures.get(s.id)!,
  }));
}

/** The line under a card's headline: the outlet's first sentence, or ours where it gave no whole one. */
export const cardText = (
  s: Pick<Dated, "title" | "description" | "context"> & { articles: Pick<Article, "description">[] },
): string | null =>
  blurb(s.description ?? s.articles.find((a) => a.description)?.description ?? null, s.title) ??
  blurb(paragraphs(s.context ?? null)[0] ?? null, s.title);

const toCard = (s: Dated, picture: Picture): Card => ({
  picture,
  id: s.id,
  title: s.title,
  category: s.category,
  country: s.country,
  status: s.status,
  complete: s.complete,
  followers: followersOf(s),
  at: newsTime(s),
  text: cardText(s),
  outlet: s.articles[0].outlet,
  sources: s.articles.length,
});

async function toCards(stories: Dated[]): Promise<Card[]> {
  const pictures = await picturesOf(stories);
  return stories.map((s) => toCard(s, pictures.get(s.id)!));
}

export async function getCards(filters: Picks, show: number): Promise<Feed> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  const { sort, ...where } = filters;
  const stories = await getListed(where);
  const feed = sort ? sortBy(sort, stories, Date.now()) : arrange(stories);
  const first = feed.slice(0, show).map((s) => s.id);
  const cards = new Map((await getStories(first)).map((c) => [c.id, c]));
  return {
    cards: first.flatMap((id) => cards.get(id) ?? []),
    order: feed.map((s) => s.id),
    traits: traitsOf(feed),
    ...(sort && { sort }),
    total: feed.length,
    now: Date.now(),
  };
}

/** The countries that have a story right now, by region. */
export async function getPlaces(): Promise<Partial<Record<WorldRegion, string[]>>> {
  const places: Partial<Record<WorldRegion, string[]>> = {};
  for (const { region, country } of await getListed({ topics: [], places: [] })) {
    if (!region || !country) continue;
    const list = (places[region] ??= []);
    if (!list.includes(country)) list.push(country);
  }
  return places;
}
