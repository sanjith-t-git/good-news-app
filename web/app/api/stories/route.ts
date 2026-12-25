import { asPlaces, asSort, asTopics } from "@/lib/present";
import { getCards, getNews, getPlaces, getStories, getStory } from "@/lib/stories";
import type { NextRequest } from "next/server";

/** ?ids=1,2 returns those stories, and ?news=1,2 what happened in them. ?story=1 returns everything about one. ?places=1 returns the countries with stories. Anything else is
 * a feed: ?topic=&place=&sort=&show=20, where topic and place can be lists: ?topic=education,community. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  try {
    const news = q.get("news");
    const ids = news ?? q.get("ids");
    if (ids !== null) {
      if (!/^\d{1,12}(,\d{1,12}){0,199}$/.test(ids)) {
        return Response.json({ error: "Bad ids" }, { status: 400 });
      }
      const wanted = [...new Set(ids.split(",").map(Number))].sort((a, b) => a - b);
      if (news !== null) return Response.json({ news: await getNews(wanted), now: Date.now() });
      return Response.json({ cards: await getStories(wanted), now: Date.now() });
    }
    const one = q.get("story");
    if (one !== null) {
      if (!/^\d{1,12}$/.test(one)) return Response.json({ error: "Bad story" }, { status: 400 });
      const story = await getStory(Number(one));
      return story ? Response.json({ story, now: Date.now() }) : Response.json({ error: "No such story" }, { status: 404 });
    }
    if (q.has("places")) return Response.json(await getPlaces());
    const show = Number(q.get("show") ?? 20);
    if (!Number.isInteger(show) || show < 0 || show > 300) {
      return Response.json({ error: "Bad show" }, { status: 400 });
    }
    const filters = { topics: asTopics(q.get("topic")), places: asPlaces(q.get("place")), sort: asSort(q.get("sort")) };
    return Response.json(await getCards(filters, show));
  } catch {
    return Response.json({ error: "Stories are not available right now" }, { status: 503 });
  }
}
