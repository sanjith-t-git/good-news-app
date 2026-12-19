// Small helpers that turn story data into what a reader sees. No data access here.

import {
  STORY_CATEGORIES,
  WORLD_REGIONS,
  type StoryCategory,
  type StoryStatus,
} from "./taxonomy";

export const TOPIC_CHIPS: { slug: StoryCategory; label: string }[] = [
  { slug: "community", label: "Community" },
  { slug: "health_medicine", label: "Health" },
  { slug: "science_space", label: "Science" },
  { slug: "animals_wildlife", label: "Animals" },
  { slug: "environment_climate", label: "Environment" },
  { slug: "education", label: "Education" },
  { slug: "rescue_recovery", label: "Rescue" },
  { slug: "culture_heritage", label: "Culture" },
  { slug: "innovation_technology", label: "Technology" },
  { slug: "human_rights_peace", label: "Rights and peace" },
];

export const topicLabel = (slug: StoryCategory | null, short = false) =>
  (short ? TOPIC_CHIPS : STORY_CATEGORIES).find((c) => c.slug === slug)?.label ?? null;

export const asTopic = (v: unknown): StoryCategory | undefined =>
  STORY_CATEGORIES.find((c) => c.slug === v)?.slug;


/** The address of Discover with these filters. */
export function feedHref(f: { topic?: string; place?: string }) {
  const q = new URLSearchParams();
  if (f.topic) q.set("topic", f.topic);
  if (f.place) q.set("place", f.place);
  return q.size ? `/?${q}` : "/";
}

const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });

export function placeName(country: string | null): { name: string; flag: string | null } {
  const name = country && /^[A-Z]{2}$/.test(country) ? names.of(country) : undefined;
  if (!name || !country) return { name: "World", flag: null };
  const flag = String.fromCodePoint(...[...country].map((c) => 127397 + c.charCodeAt(0)));
  return { name, flag };
}

export const regionLabel = (slug: string) => WORLD_REGIONS.find((r) => r.slug === slug)?.label;

/** A region's slug or a country's two-letter code, if it is one we know. */
export const asPlace = (v: unknown): string | undefined =>
  typeof v === "string" && (regionLabel(v) || placeName(v).flag) ? v : undefined;

export const PICTURES = [
  "turtle", "chimp", "dish", "gifts", "bee", "calf", "clinic", "telescope", "bird", "dog",
  "forest", "turbines", "school", "books", "bulb", "temple", "guitar", "dove", "boat", "houses",
  "basket", "garden", "heart", "farm", "pets", "street", "cottage", "teddy", "stockings",
] as const;
export type Picture = (typeof PICTURES)[number];

/** A picture that matches the subject wins over the topic's own, so a turtle story gets a turtle
 * and never a bee. An animal gets its own picture only when the headline names it. First match
 * wins. Subjects that come up often have several pictures, so add to these lists as new ones are
 * drawn. */
const SUBJECTS: [RegExp, Picture[]][] = [
  [/\b(turtles?|tortoises?)\b/i, ["turtle"]],
  [/\b(chimps?|chimpanzees?|monkeys?|apes?|gorillas?|orangutans?)\b/i, ["chimp"]],
  [/\b(bees?|butterfl(y|ies)|pollinators?|insects?)\b/i, ["bee"]],
  [/\b(cal(f|ves)|cows?|cattle|farm animals?)\b/i, ["calf"]],
  [/\b(dogs?|pupp(y|ies)|canine)\b/i, ["dog"]],
  [/\b(birds?|eagles?|owls?|penguins?|curlews?|cranes? chicks?)\b/i, ["bird"]],
  [/\b(teddy|stuffed animals?|toys?) ?(bears?)?\b/i, ["teddy", "gifts"]],
  [/\b(pets?|cats?|kittens?|rabbits?|humane society|spca|animal (shelter|rescue|welfare)s?)\b/i, ["pets"]],
  [/\b(animals?|farm(s|ers?|ing)?|livestock|sheep|goats?|pigs?|hens?|chickens?)\b/i, ["farm"]],
  [/\b(gifts? (to|for)|christmas|santa|presents|holiday (gift|drive|meal)s?)\b/i, ["gifts", "stockings"]],
  [/\b(food (bank|pantry|drive|items|insecurity|rescue)|foodbank|pantry|meals?|hunger|groceries)\b/i, ["basket"]],
  [/\b(garden(s|ing)?|fresh produce|plant(s|ing)? trees|orchard)\b/i, ["garden"]],
  [/\b(librar(y|ies)|books?|literacy|reading)\b/i, ["books"]],
  [/\b(concert|orchestra|band|music(al|ians?)?|choir|guitar)\b/i, ["guitar"]],
  [/\b(solar|wind (farm|power|turbines?)|renewable|clean energy)\b/i, ["turbines"]],
  [/\b(shelter|affordable homes?|housing|homeless)\b/i, ["houses", "street", "cottage"]],
];

const TOPIC_PICTURES: Record<StoryCategory, Picture[]> = {
  animals_wildlife: ["farm", "pets"],
  environment_climate: ["forest", "turbines"],
  health_medicine: ["heart", "clinic"],
  science_space: ["telescope", "dish"],
  community: ["houses", "garden", "street", "cottage"],
  education: ["school", "books"],
  innovation_technology: ["bulb"],
  rescue_recovery: ["boat"],
  culture_heritage: ["temple", "guitar"],
  human_rights_peace: ["dove"],
};

/** The same story always gets the same picture. */
export function pictureFor(s: {
  id: number;
  title: string;
  category: StoryCategory | null;
}): Picture {
  const match = SUBJECTS.find(([re]) => re.test(s.title));
  const options: Picture[] = match?.[1] ?? (s.category ? TOPIC_PICTURES[s.category] : ["forest"]);
  return options[s.id % options.length];
}

/** Longer text, as paragraphs. */
export const paragraphs = (text: string | null): string[] =>
  (text ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

/** The opening of the article's own preview text, ended at a sentence when one fits. */
export function blurb(text: string | null, max = 160): string | null {
  if (!text) return null;
  const t = text
    .replace(/\s+/g, " ")
    .replace(/^[A-Z][\w .,'’]{1,40}(\([A-Z0-9 ./-]{2,20}\))? ?[–—-]{1,2} (?=[A-Z])/, "")
    .trim();
  if (t.length < 20) return null;
  // Some outlets cut their own text short, often in the middle of a word.
  const unfinished = /(\.{3}|…)$/.test(t);
  if (t.length <= max && !unfinished) return t;
  const cut = t.slice(0, max);
  const stop = Math.max(...[". ", "! ", "? "].map((m) => cut.lastIndexOf(m)));
  if (stop > 50) return cut.slice(0, stop + 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:–—-]+$/, "")}…`;
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31536000],
  ["month", 2592000],
  ["week", 604800],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];
const relative = new Intl.RelativeTimeFormat("en", { numeric: "always" });

/** The time a cached page is made. Pages are remade every five minutes, so "2 hours ago" stays
 * close enough. */
export const clock = () => Date.now();

export function timeAgo(iso: string | null, now: number): string {
  if (!iso) return "";
  const seconds = (Date.parse(iso) - now) / 1000;
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relative.format(Math.trunc(seconds / size), unit);
  }
  return "just now";
}

export const followers = (n: number) =>
  n > 0 ? `${n.toLocaleString("en")} ${n === 1 ? "person is" : "people are"} following` : null;

export const outletName = (outlet: string) => outlet.replace(/^www\./, "");

/** Article addresses come from outside, so anything that isn't a web link is dropped. */
export const safeUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : null);

export const STANDING: Record<StoryStatus, { step: 1 | 2 | 3; name: string; note: string }> = {
  new: { step: 1, name: "just started", note: "When something new happens, it will show up here." },
  developing: { step: 2, name: "developing", note: "It's moving. New steps are added as they happen." },
  resolved: { step: 3, name: "resolved", note: "This story reached its ending." },
  quiet: { step: 2, name: "quiet for now", note: "No news lately. We're still watching." },
  ended_differently: { step: 3, name: "ended differently", note: "It didn't end the way people hoped." },
  closed: { step: 3, name: "closed", note: "We stopped following this one." },
};
