import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  asSort,
  asPlaces,
  asTopics,
  blurb,
  feedHref,
  followers,
  dealPictures,
  picturesFor,
  PICTURES,
  placeName,
  safeUrl,
  timeAgo,
  togglePlace,
  toggleTopic,
  TOPIC_CHIPS,
  type Pictured,
} from "@/lib/present";
import { STORY_CATEGORIES, WORLD_REGIONS } from "@/lib/taxonomy";

describe("topics and places", () => {
  it("has a chip for every topic", () => {
    expect(TOPIC_CHIPS.map((c) => c.slug).sort()).toEqual(STORY_CATEGORIES.map((c) => c.slug).sort());
  });
  it("ignores filters it doesn't know", () => {
    expect(asTopics("community")).toEqual(["community"]);
    expect(asTopics("education,sports,community,education")).toEqual(asTopics("community,education"));
    expect(asTopics("education,sports,community,education")).toHaveLength(2);
    expect(asTopics(null)).toEqual([]);
    expect(asPlaces("KE,QQ,asia,IE)")).toEqual(["asia", "KE"]);
    expect(asPlaces(["asia"])).toEqual([]);
  });
  it("adds a filter, and takes it off when it is chosen again", () => {
    expect(toggleTopic(["education"], "community")).toEqual(["education", "community"]);
    expect(toggleTopic(["education", "community"], "education")).toEqual(["community"]);
    expect(togglePlace(["KE"], "IE", "europe", ["IE", "GB"])).toEqual(["KE", "IE"]);
    expect(togglePlace(["KE", "IE"], "KE", "africa", ["KE"])).toEqual(["IE"]);
    // A region and its own countries never stand side by side.
    expect(togglePlace(["KE", "IE"], "europe", "europe", ["IE", "GB"])).toEqual(["KE", "europe"]);
    expect(togglePlace(["KE", "europe"], "GB", "europe", ["IE", "GB"])).toEqual(["KE", "GB"]);
  });
  it("builds short addresses", () => {
    expect(feedHref({})).toBe("/");
    expect(feedHref({ topics: ["education"], places: ["asia"] })).toBe(
      "/?topic=education&place=asia",
    );
    expect(feedHref({ topics: ["education"], sort: "latest" })).toBe("/?topic=education&sort=latest");
    expect([asSort("latest"), asSort("oldest"), asSort(undefined)]).toEqual(["latest", undefined, undefined]);
    expect(feedHref({ places: ["KE", "IE"] }, "/reels")).toBe("/reels?place=IE,KE");
  });
  it("names a country, or the world when there is none", () => {
    expect(placeName("KE")).toEqual({ name: "Kenya", flag: "🇰🇪" });
    expect(placeName(null)).toEqual({ name: "World", flag: null });
    expect(placeName("zz1").flag).toBeNull();
  });
});

describe("pictures", () => {
  // The law keeps a red cross on white for the Red Cross and army medics (18 U.S.C. 706).
  it("has no red cross", () => {
    const red = (fill: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(fill.slice(i, i + 2), 16));
      return r > 150 && r > 1.6 * g && r > 1.6 * b;
    };
    const found = ["art", "souvenirs"].flatMap((dir) => readdirSync(`public/${dir}`).map((f) => `public/${dir}/${f}`)).filter((f) => {
      const bars = [...readFileSync(f, "utf8").matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*? fill="(#[0-9A-F]{6})"/gi)]
        .filter((m) => red(m[5]))
        .map((m) => m.slice(1, 5).map(Number));
      return bars.some(([x, y, w, h]) =>
        bars.some(([x2, y2, w2, h2]) => w > h && h2 > w2 && Math.abs(x + w / 2 - x2 - w2 / 2) < 2 && Math.abs(y + h / 2 - y2 - h2 / 2) < 2),
      );
    });
    expect(found).toEqual([]);
  });
  it("has a landscape for every region, and the world", () => {
    expect(readdirSync("public/places").sort()).toEqual(
      ["world", ...WORLD_REGIONS.map((r) => r.slug)].map((p) => `${p}.svg`).sort(),
    );
  });

  const all = (title: string, category: Pictured["category"] = null) => picturesFor({ title, category });

  it("has one file for every picture and no spare files", () => {
    expect(readdirSync("public/art").sort()).toEqual(PICTURES.map((p) => `${p}.svg`).sort());
    expect(existsSync("public/art/turtle.svg")).toBe(true);
  });
  it("matches the subject before the topic", () => {
    expect(all("Sea turtles return", "animals_wildlife")).toEqual(["turtle"]);
    expect(all("Shelter dog finds a home", "animals_wildlife")).toEqual(["dog", "dogwalk"]);
    expect(all("Third graders collect donations for Humane Society")).toContain("pets");
    expect(all("Sanctuary gives animals a new start")).toEqual(["farm"]);
    expect(all("Officers hand out stuffed animals")).toContain("teddy");
    expect(all("Motorcycle club delivers toys to kids in shelter")).toEqual(["motorbike"]);
    expect(all("$10 bandage helped save four-year-old's life")).toEqual(["bandage"]);
  });
  it("shows what a headline is about", () => {
    for (const [title, picture] of [
      ["Rare seahorses discovered in Sydney Harbour", "seahorse"],
      ["Staff raise £1,610 for riding charity", "horse"],
      ["Scientist discovers unique species of bellflower", "wildflower"],
      ["Imaging reveals new Jurassic reptile species", "fossil"],
      ["Astronomers uncover nearly pristine gas in ancient galaxy", "galaxy"],
      ["SpaceX launches Starship", "rocket"],
      ["Lithium-ion batteries fully charged in 4 minutes", "battery"],
      ["Company raises £15,060 for Yorkshire Air Ambulance", "helicopter"],
      ["Mail carrier honored for saving man's life on the job", "ambulance"],
      ["Shop with a Cop event helps 86 children", "policecar"],
      ["Mom gets car after breakdown forced her out of work", "car"],
      ["Foster parent offers a lasting family home", "home"],
      ["Rescued dog welcomes six puppies", "puppies"],
      ["Santa visits NICU for photos", "santa"],
      ["Residents line street with giant reindeer", "reindeer"],
      ["Salvation Army Angel Tree brings gifts to 920 children", "angeltree"],
      ["Village shop gets a defibrillator", "defibrillator"],
      ["Nurse walks 100 miles for her patients", "nurse"],
      ["Help keep Suffolk hedgehogs cosy", "hedgehog"],
      ["Malnourished squirrels in rehab", "squirrel"],
      ["Animal control helps a hawk in distress", "owl"],
      ["Staff raise £1,600 in charity skydive", "skydiver"],
      ["Teen gets a wheelchair ramp", "wheelchair"],
      ["Fun run raises £28k", "runner"],
      ["Grant helps families living with dementia", "granny"],
      ["32 babies born at regional hospital", "baby"],
      ["Gut bacteria that record changes in DNA", "dna"],
      ["Volunteers build 20 beds for children", "hands"],
      ["Town festival opens", "ferriswheel"],
      ["Baker turns 100", "cake"],
    ] as const) expect(all(title, "science_space")[0], title).toBe(picture);
    expect(all("Children's care home gets a garden")).not.toContain("car");
    // Names that only sound like something else.
    expect(all("United Way of Santa Barbara County helps 400 families")).not.toContain("santa");
    expect(all("$1,000 donation to the Swan Valley Food Bank")).toContain("soup");
    expect(all("Treats and wagging tails: Cape Coral Animal Shelter")).toContain("pets");
    expect(all("Girl with cat eye syndrome gets support", "health_medicine")).not.toContain("cat");
    expect(all("Zombie cells spotted with PET scans", "health_medicine")).not.toContain("pets");
    expect(all("Program lets residents foster shelter animals for the holidays")).toContain("petwindow");
  });
  it("keeps holiday pictures for holiday stories", () => {
    expect(all("Volunteers hand out 600 gifts to children")).not.toContain("gifts");
    expect(all("Lodge brings Christmas gifts to families")).toContain("gifts");
  });
  it("matches whole words only", () => {
    expect(all("Beer festival opens", "science_space")).not.toContain("bee");
    expect(all("Village gets grapes", "animals_wildlife")).toContain("farm");
  });
  it("always has pictures, and uses every one it has", () => {
    for (const c of STORY_CATEGORIES) expect(all("x", c.slug).length).toBeGreaterThan(0);
    expect(all("x").length).toBeGreaterThan(0);
    const source = readFileSync("lib/present.ts", "utf8").split("const TOYS")[1];
    expect(PICTURES.filter((p) => !source.includes(`"${p}"`))).toEqual([]);
  });

  const toy = (id: number): Pictured => ({ id, title: `Toy drive number ${id}`, category: "community" });
  const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => toy(from + i));
  it("brings the same picture back as late as it can", () => {
    const dealt = [...dealPictures(range(1, 21)).values()];
    const choices = all("Toy drive").length;
    for (let i = 0; i + choices <= dealt.length; i++) {
      expect(new Set(dealt.slice(i, i + choices)).size).toBe(choices);
    }
  });
  it("never changes an earlier story's picture when new ones arrive", () => {
    const before = dealPictures(range(1, 9));
    const after = dealPictures(range(1, 30));
    for (const [id, p] of before) expect(after.get(id)).toBe(p);
  });
});

describe("text", () => {
  it("drops the dateline and ends at a sentence", () => {
    const long = "WINONA, Minn. (WXOW) – It has been one week since the shelter opened its doors. " + "More ".repeat(40);
    expect(blurb(long, "")).toBe("It has been one week since the shelter opened its doors.");
  });
  it("shows a whole sentence or nothing, never part of one", () => {
    const long = `The charity gave ${"many ".repeat(40)}toys to children in hospital.`;
    expect(blurb(`${long} More to come.`, "")).toBe(long);
    expect(blurb("word ".repeat(60), "")).toBeNull();
    expect(blurb(`The charity gave ${"many ".repeat(80)}toys.`, "")).toBeNull();
    expect(blurb("Volunteers across the county spent the weekend wrapping gifts for fam...", "")).toBeNull();
    expect(blurb("100 toys for children at the county hospital", "")).toBe("100 toys for children at the county hospital");
  });
  it("shows one sentence, and no more", () => {
    expect(blurb("The food bank received a $10,000 grant on Monday. It will buy a van. It will also buy a fridge.", "")).toBe(
      "The food bank received a $10,000 grant on Monday.",
    );
    expect(blurb("The Salvation Army needs about $70,000 by Dec. 24 to meet its goal. Bells are ringing.", "")).toBe(
      "The Salvation Army needs about $70,000 by Dec. 24 to meet its goal.",
    );
    expect(blurb("Nurses, doctors and porters at St. Mary's hospital in the U.S. Virgin Islands sang together. Then they ate.", "")).toBe(
      "Nurses, doctors and porters at St. Mary's hospital in the U.S. Virgin Islands sang together.",
    );
  });
  it("doesn't end a sentence at a time of day", () => {
    const party = "The shelter held a party for its dogs and cats from 11 a.m. to 6 p.m. with gifts from neighbors.";
    expect(blurb(party, "")).toBe(party);
  });
  it("leaves out a preview that only repeats the headline", () => {
    expect(blurb("Auxiliary donates $200,000 for new hospital equipment", "Auxiliary donates $200,000 for new hospital equipment")).toBeNull();
  });
  it("skips empty or tiny previews", () => {
    expect(blurb("They brought more than 140 toys to the annual charity drive. They also gave cards to s...", "")).toBe(
      "They brought more than 140 toys to the annual charity drive.",
    );
    expect(blurb(null, "")).toBeNull();
    expect(blurb("Read more", "")).toBeNull();
  });
  it("drops words copied from the headline without their signs", () => {
    const title = "$10 bandage helped save four-year-old's life after snake bite";
    expect(blurb("10 bandage helped: A mother is urging everyone to buy a snake bandage.", title)).toBe(
      "A mother is urging everyone to buy a snake bandage.",
    );
    expect(blurb("10 bandage helped: The initial report was . The report states: The.", title)).toBeNull();
    expect(blurb("The mother said: buy one for every car and every bag.", title)).toBe(
      "The mother said: buy one for every car and every bag.",
    );
  });
  it("says how long ago", () => {
    const now = Date.parse("2026-12-18T12:00:00Z");
    expect(timeAgo("2026-12-18T09:30:00Z", now)).toBe("2 hours ago");
    expect(timeAgo("2026-12-17T11:00:00Z", now)).toBe("1 day ago");
    expect(timeAgo("2026-12-18T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-12-17T17:00:00Z", now, true)).toBe("19h ago");
    expect(timeAgo(null, now)).toBe("");
  });
  it("hides a follower count of zero", () => {
    expect(followers(0)).toBeNull();
    expect(followers(1)).toBe("1 person is following");
    expect(followers(2184)).toBe("2,184 people are following");
  });
  it("only links to web pages", () => {
    expect(safeUrl("https://a.org/x")).toBe("https://a.org/x");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
  });
});
