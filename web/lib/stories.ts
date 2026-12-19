// Reads stories from the database's public REST API. Row level security decides what a visitor
// may see, so this uses the publishable key and nothing else.

import { cacheLife } from "next/cache";
import { blurb } from "./present";
import { WORLD_REGIONS, type StoryCategory, type StoryStatus, type WorldRegion } from "./taxonomy";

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
  follower_count: number;
  first_seen_at: string;
  last_update_at: string;
  articles: Article[];
};

/** `context` is a few paragraphs of our own words, split by blank lines. Many stories have none. */
export type StoryPage = Story & { context: string | null; story_updates: StoryUpdate[] };
/** A place is a world region or a two-letter country code. */
export type Filters = { topic?: StoryCategory; place?: string };

/** What a card needs, and nothing more, so lists stay small on a phone. */
export type Card = Pick<
  Story,
  "id" | "title" | "category" | "country" | "status" | "follower_count" | "last_update_at"
> & { text: string | null; outlet: string; sources: number };
export type Feed = { cards: Card[]; total: number; newest: number; now: number };

const ARTICLE = "id,url,title,outlet,description,published_at,feel_good_score";
const STORY = `id,title,description,category,country,region,status,follower_count,first_seen_at,last_update_at,articles(${ARTICLE})`;
const LIMIT = 300;

/** From this moment the pipeline saved only feel-good stories and reviewed science and health
 * picks. Older stories were let in by a looser rule, so they must earn their place by score. */
const SCREENED_SINCE = Date.parse("2026-12-18T21:00:00Z");
const FEEL_GOOD_FLOOR = 0.85;

export const feelGood = (s: Pick<Story, "articles">) =>
  Math.max(0, ...s.articles.map((a) => a.feel_good_score ?? 0));

export const belongs = (s: Pick<Story, "articles" | "first_seen_at">) =>
  s.articles.length > 0 &&
  (Date.parse(s.first_seen_at) >= SCREENED_SINCE || feelGood(s) >= FEEL_GOOD_FLOOR);

/** Newest activity first, except that the warmest of the newest few takes the large card. */
export function arrange(stories: Story[]): Story[] {
  const sorted = [...stories].sort(
    (a, b) => Date.parse(b.last_update_at) - Date.parse(a.last_update_at) || b.id - a.id,
  );
  const lead = sorted.slice(0, 8).reduce<Story | null>(
    (best, s) => (best && feelGood(best) >= feelGood(s) ? best : s),
    null,
  );
  return lead ? [lead, ...sorted.filter((s) => s !== lead)] : sorted;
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

export async function getFeed({ topic, place }: Filters): Promise<Story[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  const params: Record<string, string> = {
    select: STORY,
    order: "last_update_at.desc",
    limit: String(LIMIT),
  };
  if (topic) params.category = `eq.${topic}`;
  if (place) params[WORLD_REGIONS.some((r) => r.slug === place) ? "region" : "country"] = `eq.${place}`;
  return arrange((await read<Story>(params)).filter(belongs));
}

export async function getStory(id: number): Promise<StoryPage | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  const rows = await read<StoryPage>({
    select: `${STORY},context,story_updates(id,article_ids,update_text,created_at)`,
    id: `eq.${id}`,
  });
  return rows[0]?.articles.length ? rows[0] : null;
}

export async function getStories(ids: number[]): Promise<Story[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  if (!ids.length) return [];
  return (await read<Story>({ select: STORY, id: `in.(${ids.join(",")})` })).filter(
    (s) => s.articles.length > 0,
  );
}

export const toCard = (s: Story): Card => ({
  id: s.id,
  title: s.title,
  category: s.category,
  country: s.country,
  status: s.status,
  follower_count: s.follower_count,
  last_update_at: s.last_update_at,
  text: blurb(s.description ?? s.articles.find((a) => a.description)?.description ?? null, 320),
  outlet: s.articles[0].outlet,
  sources: s.articles.length,
});

export async function getCards(filters: Filters, show: number): Promise<Feed> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  const feed = await getFeed(filters);
  return {
    cards: feed.slice(0, show).map(toCard),
    total: feed.length,
    newest: feed.reduce((n, s) => Math.max(n, s.id), 0),
    now: Date.now(),
  };
}

/** The countries that have a story right now, by region. */
export async function getPlaces(): Promise<Partial<Record<WorldRegion, string[]>>> {
  const places: Partial<Record<WorldRegion, string[]>> = {};
  for (const { region, country } of await getFeed({})) {
    if (!region || !country) continue;
    const list = (places[region] ??= []);
    if (!list.includes(country)) list.push(country);
  }
  return places;
}
