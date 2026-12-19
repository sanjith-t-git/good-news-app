import { asPlaces, asTopics } from "@/lib/present";
import { getCards, getPlaces, getStories } from "@/lib/stories";
import type { NextRequest } from "next/server";

/** ?ids=1,2 returns those stories. ?places=1 returns the countries with stories. Anything else is
 * a feed: ?topic=&place=&show=20, where topic and place can be lists: ?topic=education,community. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  try {
    const ids = q.get("ids");
    if (ids !== null) {
      if (!/^\d{1,12}(,\d{1,12}){0,199}$/.test(ids)) {
        return Response.json({ error: "Bad ids" }, { status: 400 });
      }
      const wanted = [...new Set(ids.split(",").map(Number))].sort((a, b) => a - b);
      return Response.json({ cards: await getStories(wanted), now: Date.now() });
    }
    if (q.has("places")) return Response.json(await getPlaces());
    const show = Number(q.get("show") ?? 20);
    if (!Number.isInteger(show) || show < 0 || show > 300) {
      return Response.json({ error: "Bad show" }, { status: 400 });
    }
    const filters = { topics: asTopics(q.get("topic")), places: asPlaces(q.get("place")) };
    return Response.json(await getCards(filters, show));
  } catch {
    return Response.json({ error: "Stories are not available right now" }, { status: 503 });
  }
}
