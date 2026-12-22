// The passport: which page a country's stamp is on, and what its stamp looks like. No drawing here.

/** A country a story was read from, the story that brought it, and when. */
export type Stamp = { country: string; story: number | null; at: number };

// The 193 members of the United Nations and its two observers count towards a page's total. Every
// other place with a code of its own (`also`) gets a stamp just the same.
const PAGES = [
  {
    key: "africa",
    name: "Africa",
    places: "africa",
    countries:
      "DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW",
    also: "EH IO RE SH YT",
  },
  {
    key: "asia",
    name: "Asia",
    places: "asia,middle_east",
    countries:
      "AF AM AZ BH BD BT BN KH CN CY GE IN ID IR IQ IL JP JO KZ KW KG LA LB MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TJ TH TL TR TM AE UZ VN YE",
    also: "HK MO TW",
  },
  {
    key: "europe",
    name: "Europe",
    places: "europe",
    countries:
      "AL AD AT BY BE BA BG HR CZ DK EE FI FR DE GR VA HU IS IE IT LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB",
    also: "AX FO GG GI IM JE SJ XK",
  },
  {
    key: "north-america",
    name: "North America",
    places: "latin_america_caribbean,north_america",
    countries: "AG BS BB BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US",
    also: "AI AN AW BL BM BQ CW GL GP KY MF MQ MS PM PR SX TC VG VI",
  },
  {
    key: "south-america",
    name: "South America",
    places: "latin_america_caribbean",
    countries: "AR BO BR CL CO EC GY PY PE SR UY VE",
    also: "FK GF GS",
  },
  {
    key: "oceania",
    name: "Oceania",
    places: "oceania",
    countries: "AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU",
    also: "AS CC CK CX GU HM MP NC NF NU PF PN TK UM WF",
  },
  { key: "antarctica", name: "Antarctica", places: "", countries: "", also: "AQ BV TF" },
].map((p) => ({ ...p, countries: p.countries.split(" ").filter(Boolean), also: p.also.split(" ") }));

export type Continent = (typeof PAGES)[number];
export const CONTINENTS: readonly Continent[] = PAGES;

const where = new Map(PAGES.flatMap((p) => [...p.countries, ...p.also].map((code) => [code, p] as const)));
/** undefined for something that is not a place on the map. */
export const continentOf = (country: string) => where.get(country);

const several = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const plus = (n: number) => (n ? ` and ${several(n, "more place", "more places")}` : "");

/** "2 of 54 countries", as it stands under a page's name. */
export function tallyOf(continent: Continent, stamps: Stamp[]) {
  const got = stamps.filter((s) => continent.countries.includes(s.country)).length;
  const others = stamps.length - got;
  if (!continent.countries.length) return several(others, "place", "places");
  return `${got} of ${continent.countries.length} countries${plus(others)}`;
}

/** "10 countries on 5 continents", for the cover. */
export function totalOf(stamps: Stamp[]) {
  const pages = new Set(stamps.map((s) => continentOf(s.country)));
  const got = stamps.filter((s) => continentOf(s.country)?.countries.includes(s.country)).length;
  return `${several(got, "country", "countries")}${plus(stamps.length - got)} on ${several(pages.size, "continent", "continents")}`;
}

export const nth = (n: number) => {
  const teen = n % 100 > 10 && n % 100 < 14;
  return `${n}${(!teen && { 1: "st", 2: "nd", 3: "rd" }[n % 10]) || "th"}`;
};

/** What a new stamp means for the passport it goes into. `stamps` already has it. */
export function newsOf(stamp: Stamp, stamps: Stamp[]) {
  const continent = continentOf(stamp.country);
  const here = stamps.filter((s) => continentOf(s.country) === continent).length;
  if (stamps.length === 1) return "Your very first stamp.";
  const place = continent?.name ?? "there";
  return `Your ${nth(stamps.length)} stamp, and your ${here === 1 ? "first" : nth(here)} from ${place}.`;
}

export const PER_SHEET = 4;
/** What is on one sheet of a continent's pad. */
export type PadSheet = { stamps: Stamp[]; empty: number };
/** One page of the book: a continent, with a pad of as many sheets as its stamps need. */
export type Leaf = { key: string; continent: Continent; all: Stamp[]; sheets: PadSheet[] };

/** The pages after the cover, with stamps in the order they were earned. */
export function leavesOf(stamps: Stamp[]): Leaf[] {
  const inOrder = [...stamps].sort((a, b) => a.at - b.at || a.country.localeCompare(b.country));
  return CONTINENTS.flatMap((continent) => {
    const all = inOrder.filter((s) => continentOf(s.country) === continent);
    if (!all.length && !continent.countries.length) return []; // Antarctica only once it has been read about
    const left = continent.countries.filter((c) => !all.some((s) => s.country === c)).length;
    const sheets = Array.from({ length: Math.max(1, Math.ceil(all.length / PER_SHEET)) }, (_, i) => {
      const some = all.slice(i * PER_SHEET, (i + 1) * PER_SHEET);
      return { stamps: some, empty: Math.min(PER_SHEET - some.length, left) };
    });
    return [{ key: continent.key, continent, all, sheets }];
  });
}
/** The sheet with a country's stamp, or -1. */
export const sheetWith = (leaf: Leaf, country: string) => leaf.sheets.findIndex((s) => s.stamps.some((t) => t.country === country));
export const leafWith = (leaves: Leaf[], country: string) => leaves.find((l) => sheetWith(l, country) >= 0)?.key;

const SHAPES = ["oval", "box", "hex", "ticket"] as const;
const INKS = ["#2f7d5a", "#b1492f", "#2d4a73", "#7a3b63"] as const;
export type Shape = (typeof SHAPES)[number];

/** Every country has one stamp, the same in everybody's passport. */
export function lookOf(country: string): { shape: Shape; ink: string; tilt: number } {
  const n = (country.charCodeAt(0) - 65) * 26 + country.charCodeAt(1) - 65;
  const tilt = 3 + (n % 4);
  return { shape: SHAPES[n % 4], ink: INKS[(n * 7 + Math.floor(n / 26)) % 4], tilt: n % 2 ? tilt : -tilt };
}

/** A name on one line, or on the two that come out most even. */
export function linesOf(name: string): string[] {
  const words = name.split(" ");
  if (name.length <= 12 || words.length === 1) return [name];
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const longest = (pair: string[]) => Math.max(...pair.map((l) => l.length));
  return cuts.reduce((best, cut) => (longest(cut) < longest(best) ? cut : best));
}

/** "Dec 21, 2026" on the reader's own calendar. */
export const dayOf = (at: number) =>
  new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", year: "numeric" }).format(at);
