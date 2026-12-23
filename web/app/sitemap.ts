import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { getFeed } from "@/lib/stories";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const stories = await getFeed({ topics: [], places: [] }).catch(() => []);
  return [
    { url: SITE, changeFrequency: "hourly", priority: 1 },
    ...["/reels", "/house", "/passport", "/about", "/privacy", "/cookies", "/terms"].map((path) => ({ url: `${SITE}${path}` })),
    ...stories.map((s) => ({ url: `${SITE}/story/${s.id}`, lastModified: s.last_update_at })),
  ];
}
