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

/** What a reader wants to see: any of these topics, in any of these places. Empty means all. */
export type Picks = { topics: StoryCategory[]; places: string[]; sort?: Sort };

/** The orders a reader can ask for. Without one the stories come in Goody's own order, made to suit the reader. */
export const SORTS = [
  { slug: undefined, label: "For you", line: "A mix that starts with stories new to you" },
  { slug: "latest", label: "Latest", line: "The newest news first" },
  { slug: "trending", label: "Trending", line: "Recent stories that many follow or report on" },
] as const;
export type Sort = NonNullable<(typeof SORTS)[number]["slug"]>;
export const asSort = (v: unknown): Sort | undefined => SORTS.find((s) => s.slug === v)?.slug;
const listed = (v: unknown) => (typeof v === "string" ? [...new Set(v.split(","))] : []);

/** The topics in an address, in one fixed order so that the same choice has the same address. */
export const asTopics = (v: unknown): StoryCategory[] => {
  const wanted = listed(v);
  return STORY_CATEGORIES.map((c) => c.slug).filter((slug) => wanted.includes(slug));
};

/** Regions first, then countries by their code. */
export const asPlaces = (v: unknown): string[] => {
  const wanted = listed(v);
  return [
    ...WORLD_REGIONS.map((r) => r.slug).filter((slug) => wanted.includes(slug)),
    ...wanted.filter((code) => placeName(code).flag).sort(),
  ].slice(0, 30);
};

/** Adds a topic, or takes it off when it was on. */
export const toggleTopic = (topics: StoryCategory[], topic: StoryCategory) =>
  topics.includes(topic) ? topics.filter((t) => t !== topic) : [...topics, topic];

/** The same for a region or country. A region stands for all its countries, so choosing one of them
 * narrows it down, and choosing the region takes the place of the ones chosen before. */
export function togglePlace(places: string[], place: string, region: string, countries: string[]) {
  if (places.includes(place)) return places.filter((p) => p !== place);
  const covered = place === region ? countries : [region];
  return [...places.filter((p) => !covered.includes(p)), place];
}

/** The address of Discover, or of another page, with these filters. */
export function feedHref({ topics = [], places = [], sort }: Partial<Picks>, page = "/") {
  const q = [
    topics.length && `topic=${asTopics(topics.join())}`,
    places.length && `place=${asPlaces(places.join())}`,
    sort && `sort=${sort}`,
  ].filter(Boolean);
  return q.length ? `${page}?${q.join("&")}` : page;
}

const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });

export function placeName(country: string | null): { name: string; flag: string | null } {
  const name = country && /^[A-Z]{2}$/.test(country) ? names.of(country) : undefined;
  if (!name || !country) return { name: "World", flag: null };
  const flag = String.fromCodePoint(...[...country].map((c) => 127397 + c.charCodeAt(0)));
  return { name, flag };
}

export const regionLabel = (slug: string) => WORLD_REGIONS.find((r) => r.slug === slug)?.label;

/** How many stories Discover shows before the button for more, and how many each press adds. */
export const STORIES_AT_ONCE = 40;

export const PICTURES = [
  "turtle", "chimp", "dish", "gifts", "bee", "calf", "clinic", "telescope", "bird", "dog",
  "forest", "turbines", "school", "books", "bulb", "temple", "guitar", "dove", "boat", "houses",
  "basket", "garden", "heart", "farm", "pets", "street", "cottage", "teddy", "stockings",
  "train", "toybox", "rockinghorse", "motorbike", "sleigh", "wagon", "snowman", "ornaments",
  "wreath", "kettle", "snowglobe", "cocoa", "mittens", "lights", "cans", "soup", "bread", "table",
  "crate", "van", "jar", "piggybank", "sprout", "letter", "ribbon", "firetruck", "helmet",
  "lighthouse", "lifebuoy", "stethoscope", "bandage", "tooth", "hospital", "flowers", "microscope",
  "medicine", "bicycle", "playground", "backpack", "pencils", "schoolbus", "coat", "balloons",
  "cat", "rabbit", "guineapigs", "swan", "bearcub", "whale", "fox", "elephants", "woodland",
  "smallpets", "teddies", "mountains", "sunflowers", "sapling", "reef", "rainbow", "rocket", "planet",
  "flasks", "robot", "palette", "drums", "market", "quilt", "park", "lantern",
  "seahorse", "horse", "horsefield", "otter", "wildflower", "fossil", "galaxy", "battery", "ambulance", "helicopter",
  "policecar", "car", "home", "santa", "reindeer", "dogwalk", "puppies", "kitten", "firefighter", "nurse", "officer",
  "hospitalbed", "defibrillator", "angeltree", "blocks", "petwindow", "petbowl",
  "baby", "cake", "dna", "ferriswheel", "granny", "hands", "hedgehog", "owl", "runner", "skydiver", "squirrel", "wheelchair",
] as const;
export type Picture = (typeof PICTURES)[number];

const TOYS: Picture[] = ["toybox", "train", "teddy", "rockinghorse", "wagon", "teddies", "blocks"];
const CHRISTMAS: Picture[] = [
  "gifts", "stockings", "snowman", "ornaments", "sleigh", "wreath", "snowglobe", "cocoa", "lights", "mittens",
  "santa", "reindeer",
];
const FOOD: Picture[] = ["basket", "cans", "soup", "bread", "crate", "table", "van"];
const GIVING: Picture[] = ["jar", "piggybank", "sprout", "letter", "ribbon", "hands", "cake"];
const SCHOOL: Picture[] = ["school", "backpack", "pencils", "schoolbus"];

/** A picture that matches the subject wins over the topic's own, so a turtle story gets a turtle
 * and never a bee. An animal gets its own picture only when the headline names it. First match
 * wins, so the exact subjects come first and the broad ones last. Subjects that come up often
 * have several pictures, so add to these lists as new ones are drawn. */
const SUBJECTS: [RegExp, Picture[]][] = [
  [/\b(hedgehogs?)\b/i, ["hedgehog"]],
  [/\b(squirrels?|chipmunks?)\b/i, ["squirrel"]],
  [/\b(owls?|owlets?|hawks?|falcons?|kestrels?|birds? of prey)\b/i, ["owl"]],
  [/\b(turtles?|tortoises?)\b/i, ["turtle"]],
  [/\b(seahorses?)\b/i, ["seahorse"]],
  [/\b(horses?|pon(y|ies)|foals?|equine|riding (school|charity|centre|center)s?)\b/i, ["horse", "horsefield"]],
  [/\b(otters?)\b/i, ["otter"]],
  [/\b(fossils?|dinosaurs?|jurassic|triassic|cretaceous|prehistoric|pal(a)?eontolog\w*)\b/i, ["fossil"]],
  [/\b(wildflowers?|bellflowers?|orchids?|(species|kind) of (flower|plant)s?)\b/i, ["wildflower"]],
  [/\b(chimps?|chimpanzees?|monkeys?|apes?|gorillas?|orangutans?)\b/i, ["chimp"]],
  [/\b(guinea pigs?|hamsters?|gerbils?)\b/i, ["guineapigs"]],
  [/\b((bear|grizzly) cubs?|(black|brown|grizzly|wild) bears?)\b/i, ["bearcub"]],
  [/\b(elephants?)\b/i, ["elephants"]],
  [/\b(fox(es)?)\b/i, ["fox"]],
  [/\b(whales?|dolphins?|orcas?)\b/i, ["whale"]],
  [/\b((?<!cape )coral|reefs?|fish(es)?|marine life|sea life)\b/i, ["reef"]],
  [/\b(swans?(?! valley)|geese|goose|ducks?|ducklings?)\b/i, ["swan"]],
  [/\b(bees?|butterfl(y|ies)|pollinators?|insects?)\b/i, ["bee"]],
  [/\b(cal(f|ves)|cows?|cattle|farm animals?)\b/i, ["calf"]],
  [/\b(cats?(?! eye)|kittens?)\b/i, ["cat", "kitten"]],
  [/\b(rabbits?|bunn(y|ies)|hares?)\b/i, ["rabbit"]],
  [/\b(pupp(y|ies))\b/i, ["puppies"]],
  [/\b(dogs?|canine|beagles?|labradors?|spaniels?|greyhounds?|chihuahuas?|terriers?|collies?)\b/i, ["dog", "dogwalk"]],
  [/\b(birds?|eagles?(?! scouts?)|penguins?|curlews?|cranes? chicks?)\b/i, ["bird"]],
  [/\b(motorcycles?|motorbikes?|bikers?)\b/i, ["motorbike"]],
  [/\b(bicycles?|bikes?|cyclists?)\b/i, ["bicycle"]],
  [/\b(sky ?div\w*|parachut\w*(?! for))\b/i, ["skydiver"]],
  [/\b(wheelchairs?|paralympi\w*|special olympics|adaptive sports?|gift of mobility)\b/i, ["wheelchair"]],
  [/\b((fun|charity|sponsored) (runs?|walks?)|marathons?|runners?|[510]k run|parkrun)\b/i, ["runner"]],
  [/\b(knit\w*|crochet\w*|grann(y|ies)|grandm(a|as|other|others)|great-gran\w*|dementia|alzheimer\w*|nursing homes?|care homes?)\b/i, ["granny"]],
  [/\b(bandages?|first[- ]aid)\b/i, ["bandage"]],
  [/\b(air ambulances?|helicopters?|airlift\w*)\b/i, ["helicopter"]],
  [/\b(dentures?|dental|dentists?|teeth)\b/i, ["tooth"]],
  [/\b(playgrounds?)\b/i, ["playground"]],
  [/\b(coats?|jackets?|warm clothes|winter clothing)\b/i, ["coat", "mittens"]],
  [/\b(firefighters?|fire (departments?|crews?|brigades?|stations?|trucks?|engines?)|house fires?)\b/i, ["firetruck", "helmet", "firefighter"]],
  [/\b(shop with a (cop|hero)|holidays? with (a )?hero(es)?)\b/i, ["policecar", "wagon", "toybox"]],
  [/\b(cpr|aeds?|defibrillators?)\b/i, ["defibrillator", "heart"]],
  [/\b(ambulances?|paramedics?|emts?|ems|overdose|choking|sav(es?|ed|ing) .{0,24}\b(life|lives))\b/i, ["ambulance", "heart"]],
  [/\b(police|cops?|sheriff\w*|state troopers?)\b/i, ["policecar", "officer"]],
  [/\b(coast ?guard|lifeboats?|lifeguards?|water rescue|rnli|at sea)\b/i, ["lifebuoy", "lighthouse", "boat"]],
  [/\b(mountain rescue|hikers?|climbers?|(hiking|forest|mountain) trails?)\b/i, ["mountains", "helicopter"]],
  [/\b(teddy|stuffed animals?|christmas bears?)\b/i, ["teddy", "teddies"]],
  [/\b(angel trees?)\b/i, ["angeltree"]],
  [/\b(toys?)\b/i, TOYS],
  [/\b(kettles?)\b/i, ["kettle"]],
  [/\b(reindeers?)\b/i, ["reindeer"]],
  [/\b(pets?(?! scans?)|humane society|spca|(shelter|adoptable) animals?|animal (shelter|rescue|welfare|cent(er|re)|services)s?|empty the shelters|wags and whiskers)\b/i, ["pets", "smallpets", "petwindow", "petbowl"]],
  [/\b(wildlife|wild animals?|zoos?|endangered species)\b/i, ["woodland"]],
  [/\b(animals?|farm(s|ers?|ing)?|livestock|sheep|goats?|pigs?|hens?|chickens?)\b/i, ["farm"]],
  [/\b(food ?(banks?|pantr(y|ies)|drives?|items|insecurity|rescue|partners|donations?)|pantry|meals?|hunger|groceries)\b/i, FOOD],
  [/\b(foster (care|famil(y|ies)|parents?|child(ren)?|kids?)|care leavers?)\b/i, ["home"]],
  [/\b((gets?|given|gifted|receives?|wins?|donat(es?|ed)) (an? |her |his |their )?(new |used |free )*(cars?|vehicles?)|new car|car giveaway)\b/i, ["car"]],
  [/\b(santa(?! (barbara|fe|clara|cruz|ana|monica|rosa|maria))|santas)\b/i, ["santa", "sleigh"]],
  [/\b(christmas|xmas|yuletide|north pole|polar express|festive|winterfest|holiday (gifts?|drive|season|train|giving|spirit|cheer))\b/i, CHRISTMAS],
  [/\b(salvation army)\b/i, ["kettle", "soup", "jar"]],
  [/\b(gifts? (to|for)|\d gifts|presents)\b/i, ["wagon", "balloons", "letter"]],
  [/\b(plant(s|ing|ed)? trees|tree planting|saplings?|reforest\w*)\b/i, ["sapling"]],
  [/\b(garden(s|ing|ers?)?|fresh produce|orchard|flowers?)\b/i, ["garden", "sunflowers"]],
  [/\b(librar(y|ies)|books?|literacy|reading (program|club|skills)\w*)\b/i, ["books"]],
  [/\b(concert|orchestra|band|music(al|ians?)?|choir|guitar|drum(s|mers?)?)\b/i, ["guitar", "drums"]],
  [/\b(paint(ers?|ings?)|artists?|artworks?|murals?|art (show|class|exhibit)\w*)\b/i, ["palette"]],
  [/\b(solar|wind (farm|power|turbines?)|renewable|clean energy)\b/i, ["turbines"]],
  [/\b(newborns?|bab(y|ies)|births?|maternity|nicu)\b/i, ["baby"]],
  [/\b(hospitals?|hospice|medical cent(er|re)s?|(sick|ill) (kids|children)|pa?ediatric (care|patients?|wards?))\b/i, ["hospital", "flowers", "hospitalbed", "nurse"]],
  [/\b(nurses?|midwi(fe|ves))\b/i, ["nurse"]],
  [/\b(transplants?|organ (donat\w*|donors?)|kidneys?|blood (drives?|donat\w*|donors?))\b/i, ["heart", "ribbon"]],
  [/\b(clinics?)\b/i, ["clinic", "stethoscope"]],
  [/\b(cancer)\b/i, ["flowers", "heart", "ribbon"]],
  [/\b(medicines?|medications?|vaccin\w+|drugs?|treatments?)\b/i, ["medicine", "stethoscope"]],
  [/\b(dna|genes?|genetics?|genomes?|genomics?|stem cells?|crispr)\b/i, ["dna"]],
  [/\b(rockets?|astronauts?|spacecraft|spacex|starship|space station|satellites?)\b/i, ["rocket"]],
  [/\b(moon|mars|nasa|jupiter|saturn|venus|(exo)?planets?)\b/i, ["planet", "rocket"]],
  [/\b(galax(y|ies)|milky way|universe\W?s?|stellar|black holes?|supernovas?|star-forming|light[- ]years?|astronom(y|ers?))\b/i, ["galaxy", "telescope", "dish"]],
  [/\b(batter(y|ies))\b/i, ["battery"]],
  [/\b(archaeolog\w*|ancient|excavat\w*)\b/i, ["temple"]],
  [/\b(robots?|robotic|artificial intelligence|ai)\b/i, ["robot"]],
  [/\b(shelter|affordable homes?|housing|homeless)\b/i, ["houses", "street", "cottage"]],
  [/\b(schools?|students?|pupils?|classrooms?|teachers?|preschoolers?|graders?)\b/i, SCHOOL],
  [/\b(birthdays?|anniversar(y|ies)|turns (100|10\d)|bake sales?|baker(y|ies)?|cakes?)\b/i, ["cake"]],
  [/\b(fairs?|festivals?|carnivals?|parades?|funfairs?)\b/i, ["ferriswheel"]],
  [/\b(volunteer\w*|mentors?|giving tuesday|giv(es|ing) back|good causes|helping hands?)\b/i, ["hands"]],
  [/\b(small business(es)?|shops?(?! with)|stores?|farmers market)\b/i, ["market"]],
  [/(\b(donat\w+|grants?|fundrais\w+|rais(es|ed)|funding|donors?|charit(y|ies))\b|[$£€]\d)/i, GIVING],
];

const TOPIC_PICTURES: Record<StoryCategory, Picture[]> = {
  animals_wildlife: ["farm", "woodland", "pets", "smallpets", "petwindow"],
  environment_climate: ["forest", "mountains", "sapling", "sunflowers"],
  health_medicine: ["heart", "stethoscope", "clinic", "flowers"],
  science_space: ["flasks", "microscope", "bulb", "dna"],
  community: ["houses", "park", "market", "quilt", "balloons", "street", "garden", "rainbow", "cottage", "hands", "ferriswheel"],
  education: [...SCHOOL, "books"],
  innovation_technology: ["bulb", "robot"],
  rescue_recovery: ["helicopter", "ambulance", "lifebuoy"],
  culture_heritage: ["temple", "palette", "drums", "guitar"],
  human_rights_peace: ["dove", "lantern"],
};

export type Pictured = { id: number; title: string; category: StoryCategory | null };

/** Every picture that suits a story. */
export function picturesFor(s: Omit<Pictured, "id">): Picture[] {
  const match = SUBJECTS.find(([re]) => re.test(s.title));
  return match?.[1] ?? (s.category ? TOPIC_PICTURES[s.category] : ["rainbow", "mountains", "forest"]);
}

/** Gives each story the suitable picture that was used longest ago, so the same one comes back as
 * late as it can. Goes from the oldest story to the newest: a new story never changes the picture
 * of an earlier one. */
export function dealPictures(stories: Pictured[]): Map<number, Picture> {
  const dealt = new Map<number, Picture>();
  const last = new Map<Picture, number>();
  [...stories]
    .sort((a, b) => a.id - b.id)
    .forEach((s, turn) => {
      const options = picturesFor(s);
      const from = s.id % options.length;
      const inTurn = [...options.slice(from), ...options.slice(0, from)];
      const used = (p: Picture) => last.get(p) ?? -1;
      const pick = inTurn.reduce((best, p) => (used(p) < used(best) ? p : best));
      last.set(pick, turn);
      dealt.set(s.id, pick);
    });
  return dealt;
}

/** Longer text, as paragraphs. */
export const paragraphs = (text: string | null): string[] =>
  (text ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

const words = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");

/** Some sites open their summary with a few words copied from the headline, without its signs:
 * "10 bandage helped: A mother..." under "$10 bandage helped save...". Those words say nothing
 * new, so they go. Such summaries are put together by a program, so one with a hole in it ("The
 * report was .") is dropped whole. */
function withoutEcho(text: string, title: string): string {
  const [, label, rest] = text.match(/^([^:.!?]{4,80}): +(?=\S)([^]*)$/) ?? [];
  if (!label || !` ${words(title)} `.includes(` ${words(label)} `)) return text;
  return / \.( |$)/.test(rest) ? "" : rest;
}

/** An outlet's own words are shown one whole sentence at most. The rest is theirs to tell, on
 * their page. */
const LONGEST = 320;
/** A line without a full stop counts as whole up to here. Longer ones were usually cut off. */
const LINE = 120;
const ABBREVIATION = /(^|[\s(.])(\p{Lu}|Mr|Mrs|Ms|Dr|St|Ste|Mt|Ft|Jr|Sr|Sgt|Lt|Capt|Col|Gen|Gov|Sen|Rep|Rev|Prof|No|vs|Inc|Co|Ltd|Jan|Feb|Aug|Sept?|Oct|Nov|Dec)\.$/u;

/** Where the first sentence worth reading ends, or nothing if it doesn't end soon. */
function sentenceEnd(t: string): number | null {
  for (const m of t.matchAll(/[.!?]["'”’)]*(?= \P{Ll}|$)/gu)) {
    const end = m.index + m[0].length;
    if (end > LONGEST) return null;
    if (end >= 40 && !/\.{3}$/.test(t.slice(0, end)) && !ABBREVIATION.test(t.slice(0, m.index + 1))) return end;
  }
  return null;
}

/** The first whole sentence of the article's own preview text. The database picks it by the same
 * rules (first_sentence), so a change here needs one there. Never part of a sentence: a story
 * without a whole sentence shows its headline alone until it has a summary. */
export function blurb(text: string | null, title: string): string | null {
  if (!text) return null;
  const t = withoutEcho(text.replace(/\s+/g, " ").trim(), title)
    .replace(/^[A-Z][\w .,'’]{1,40}(\([A-Z0-9 ./-]{2,20}\))? ?[–—-]{1,2} (?=[A-Z])/, "")
    .trim();
  if (t.length < 20 || words(title).includes(words(t))) return null;
  const end = sentenceEnd(t);
  if (end) return t.slice(0, end);
  // Some outlets cut their own text short, often in the middle of a word.
  return t.length <= LINE && !/(\.{3}|…)$/.test(t) ? t : null;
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
const brief = new Intl.RelativeTimeFormat("en", { numeric: "always", style: "narrow" });

/** The time a cached page is made. Pages are remade every five minutes, so "2 hours ago" stays
 * close enough. */
export const clock = () => Date.now();

/** "19 hours ago", or "19h ago" where it stands in a line with other things. */
export function timeAgo(iso: string | null, now: number, short = false): string {
  if (!iso) return "";
  const seconds = (Date.parse(iso) - now) / 1000;
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return (short ? brief : relative).format(Math.trunc(seconds / size), unit);
  }
  return "just now";
}

export const followers = (n: number) =>
  n > 0 ? `${n.toLocaleString("en")} ${n === 1 ? "person is" : "people are"} following` : null;

/** The same, for a reader who follows it too. */
export const withYou = (others: number) =>
  others > 0
    ? `You and ${others.toLocaleString("en")} ${others === 1 ? "other person" : "others"} follow this`
    : "You're the first to follow this";

export const outletName = (outlet: string) => outlet.replace(/^www\./, "");

/** Article addresses come from outside, so anything that isn't a web link is dropped. */
export const safeUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : null);

/** Where a story stands, for the reader. A story the reviewer judged complete was never going to
 * develop: its first report is the whole story. Resolved and other endings come first. */
export type Standing = { step: 1 | 2 | 3; name: string; note: string };
export const COMPLETED: Standing = {
  step: 3,
  name: "story completed",
  note: "This report is the whole story. There's nothing more to follow.",
};
export const isCompleted = (s: { status: StoryStatus; complete: boolean | null }) =>
  s.complete === true && (s.status === "new" || s.status === "developing" || s.status === "quiet");
export const standingOf = (s: { status: StoryStatus; complete: boolean | null }): Standing =>
  isCompleted(s) ? COMPLETED : STANDING[s.status];

/** Nothing more will happen in it, whichever way it ended. */
export const isOver = (s: { status: StoryStatus; complete: boolean | null }) => standingOf(s).step === 3;

export const STANDING: Record<StoryStatus, { step: 1 | 2 | 3; name: string; note: string }> = {
  new: { step: 1, name: "just started", note: "When something new happens, it will show up here." },
  developing: { step: 2, name: "developing", note: "It's moving. New steps are added as they happen." },
  resolved: { step: 3, name: "resolved", note: "This story reached its ending." },
  quiet: { step: 2, name: "quiet for now", note: "No news lately. We're still watching." },
  ended_differently: { step: 3, name: "ended differently", note: "It didn't end the way people hoped." },
  closed: { step: 3, name: "closed", note: "We stopped following this one." },
};

/** An hour of the day the way the reader's phone writes it: "10 PM", or "22:00". */
export function hourName(hour: number, language?: string): string {
  const day = new Date(2027, 0, 1, hour);
  const twelve = new Intl.DateTimeFormat(language, { hour: "numeric" }).resolvedOptions().hour12;
  return new Intl.DateTimeFormat(language, twelve ? { hour: "numeric" } : { hour: "2-digit", minute: "2-digit" }).format(day);
}

/** When the articles say the news came out: the first of them to tell it. */
export const toldAt = (articles: { published_at: string | null }[]) =>
  articles.reduce<string | null>((first, { published_at: at }) => (at && (!first || Date.parse(at) < Date.parse(first)) ? at : first), null);
