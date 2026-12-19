// Spreads similar stories out, so a list never reads like one toy drive after another.

import type { StoryCategory } from "./taxonomy";

/** What a story is about, for telling similar ones apart: its kind, topic and country. */
export type Trait = { kind: string | null; topic: StoryCategory | null; country: string | null };

/** The first match wins, so what happens in a story comes before its setting. */
const KINDS: [string, RegExp][] = [
  ["animal", /\b(animals?|wildlife|zoos?|pets?|dogs?|pupp(y|ies)|cats?|kittens?|horses?|bears?|cubs?|birds?|tortoises?|turtles?|whales?|otters?|rabbits?|guinea pigs?|spca|humane society)\b/i],
  ["gifts", /\b(toys?|gifts?|presents|santa|claus|angel tree|stockings?|shoebox(es)?|gingerbread)\b/i],
  ["food", /\b(food|meals?|dinners?|pantry|pantries|groceries|turkeys?|hunger|feeds?|feeding)\b/i],
  ["rescue", /\b(rescue[ds]?|rescuers?|saves?|saved|saving|hero(es)?|lifesav\w+|found (safe|alive))\b/i],
  ["recovery", /\b(recover\w*|surgery|transplant|survivors?|cancer|treatment|therapy|diagnos\w+)\b/i],
  ["money", /(\b(donat\w+|grants?|fundrais\w+|rais(es|ed|ing)|charit(y|ies))\b|[$£€]\d)/i],
  ["christmas", /\b(christmas|holidays?|festive|xmas)\b/i],
  ["volunteers", /\b(volunteer\w*)\b/i],
];

export const kindOf = (title: string) => KINDS.find(([, re]) => re.test(title))?.[0] ?? null;

const REACH = 40; // how far down the list to look for something different
const KIND = [24, 12, 8, 5]; // the cost of repeating the kind of the story just above, two above...
const TOPIC = [4, 2, 1];
const COUNTRY = [2, 1, 1];

const repeats = (costs: number[], above: Trait[], same: (t: Trait) => boolean) =>
  costs.reduce((sum, cost, i) => {
    const t = above[above.length - 1 - i];
    return t && same(t) ? sum + cost : sum;
  }, 0);

/** Keeps the list's order as far as it can, but when the next story resembles the ones just above
 * it, a different one from further down goes first. The first story stays first, every story
 * stays in the list, and `above` holds the stories already shown before it. */
export function mix(ids: number[], traits: Record<number, Trait>, above: number[] = []): number[] {
  const none: Trait = { kind: null, topic: null, country: null };
  const of = (id: number) => traits[id] ?? none;
  const waiting = [...ids];
  const out = above.length ? [] : waiting.splice(0, 1);
  const shown = [...above.slice(-KIND.length), ...out].map(of);
  while (waiting.length) {
    const near = waiting.slice(0, REACH).map(of);
    // A kind that fills half of what is coming takes every other place, or it would pile up later.
    const common = near.find(
      ({ kind }) => kind && near.filter((t) => t.kind === kind).length * 2 >= near.length,
    )?.kind;
    const due = common && shown.at(-1)?.kind !== common;
    let best = 0;
    let least = Infinity;
    for (let i = 0; i < near.length && i / 2 < least; i++) {
      if (due && near[i].kind !== common) continue;
      const t = near[i];
      const cost =
        i / 2 +
        (t.kind ? repeats(KIND, shown, (s) => s.kind === t.kind) : 0) +
        (t.topic ? repeats(TOPIC, shown, (s) => s.topic === t.topic) : 0) +
        (t.country ? repeats(COUNTRY, shown, (s) => s.country === t.country) : 0);
      if (cost < least) [best, least] = [i, cost];
    }
    const [next] = waiting.splice(best, 1);
    out.push(next);
    shown.push(of(next));
  }
  return out;
}
