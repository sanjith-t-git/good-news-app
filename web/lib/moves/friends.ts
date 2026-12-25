// People who help, Santa and his reindeer, and pets that look for a home. All of them have legs, arms,
// tails and heads that turn at their joints.

import { at, blink, breeze, find, flurry, go, hop, sides, sky, sway, swell, toss, turns, type Moves, type Theme } from "./tools";

type Part = SVGGraphicsElement;

const one = (svg: Element, part: string, move: (el: Part, i: number) => Animation | Animation[]) => find(svg, part).flatMap(move);
/** Comes up a little, looks around and goes down again. */
const peek = (el: Part, high: number, turn: number, delay: number, neck: string) =>
  go(el, 1500, ["translateY(0) rotate(0deg)", `translateY(${-high}px) rotate(${turn}deg)`, `translateY(${-high}px) rotate(${-turn}deg)`, "translateY(0) rotate(0deg)"], { around: neck, delay, when: [0, 0.3, 0.68, 1] });

const wave = (svg: Element, elbow: string) => one(svg, "arm", (a) => turns(a, 2400, [-15, 10, -15, 10, -15, 6], elbow));

/** Somebody who waves: the four drawn like this have the same joints. */
const person = (sound: Moves["sound"], extra: (svg: SVGSVGElement) => Animation[], more: (svg: SVGSVGElement) => Animation[] = () => []): Moves => ({
  sound,
  quiet: (svg) => [...one(svg, "head", (h) => [...blink(h, [167.6, 193.6], 4700), sway(h, 1.6, 3300, at(180, 126))]), ...sky(svg), ...more(svg)],
  tap: (svg) => [...wave(svg, at(218, 150)), ...one(svg, "head", (h) => turns(h, 2400, [5, 5, -3], at(180, 126))), ...extra(svg)],
});

const legs = (svg: Element, xs: number[], hip: number, far: number, ms = 2200) =>
  one(svg, "leg", (l, i) => turns(l, ms, i % 3 === 0 ? [far, -far, far, -far] : [-far, far, -far, far], at(xs[i], hip)));

export const FRIENDS: Theme = {
  /** Santa waves, and the presents in his sack hop. */
  santa: {
    sound: "bells",
    quiet: (svg) => [...flurry(svg), ...one(svg, "head", (h) => [...blink(h, [168.6, 192.6], 5100), sway(h, 1.6, 3400, at(180, 140))])],
    tap: (svg) => [
      ...wave(svg, at(216, 146)),
      ...one(svg, "head", (h) => turns(h, 2400, [4, -4, 4, -2], at(180, 140))),
      ...one(svg, "sack", (s) => hop(s, 5, at(102, 206), 500)),
    ],
  },

  /** The reindeer trots on the spot. */
  reindeer: {
    sound: "bells",
    quiet: (svg) => [
      ...flurry(svg),
      ...one(svg, "head", (h) => [...blink(h, [112.8], 4500), sway(h, 2, 3100, at(150, 138))]),
      ...one(svg, "tail", (t) => sway(t, 14, 1500, at(252, 120))),
      ...breeze(svg, "grass"),
    ],
    tap: (svg) => [
      ...legs(svg, [168, 232, 150, 250], 140, 11),
      ...one(svg, "head", (h) => turns(h, 2200, [-6, 4, -6, 4], at(150, 138))),
      ...one(svg, "tail", (t) => turns(t, 2200, [16, -12, 16, -12], at(252, 120))),
    ],
  },

  /** The dog walks on the spot and wags its tail. */
  dogwalk: {
    sound: "pat",
    quiet: (svg) => [
      ...sky(svg),
      ...one(svg, "head", (h) => [...blink(h, [97], 4300), sway(h, 1.8, 2900, at(140, 130))]),
      ...one(svg, "tail", (t) => sway(t, 16, 620, at(248, 132))),
      ...one(svg, "tongue", (t) => sway(t, 5, 900, at(74, 104))),
    ],
    tap: (svg) => [
      ...legs(svg, [164, 226, 144, 244], 138, 13),
      ...one(svg, "head", (h) => turns(h, 2200, [-5, 4, -5, 4], at(140, 130))),
      ...one(svg, "ear", (e) => turns(e, 2200, [10, -6, 10, -6], at(130, 54), 80)),
      ...one(svg, "tail", (t) => turns(t, 2200, [14, -14, 14, -14, 14, -14], at(248, 132))),
    ],
  },

  /** The puppies look out of their basket, one after the other. */
  puppies: {
    sound: "hop",
    quiet: (svg) => one(svg, "puppy", (p, i) => [...blink(p, [-12.5, 13.5], 4100 + i * 700), sway(p, 2, 2700 + i * 400, "50% 100%")]),
    tap: (svg) => [
      ...one(svg, "puppy", (p, i) => peek(p, 13, i === 1 ? -7 : 7, [0, 380, 760][i], "50% 100%")),
      ...one(svg, "bow", (b) => turns(b, 1500, [8, -8, 5], at(180, 153), 500)),
    ],
  },

  /** The kitten waves with its paw. */
  kitten: {
    sound: "mew",
    quiet: (svg) => [...one(svg, "head", (h) => [...blink(h, [161, 201], 4700), sway(h, 1.8, 3100, at(180, 116))]), ...one(svg, "tail", (t) => sway(t, 8, 2100, at(224, 150)))],
    tap: (svg) => [
      ...one(svg, "paw", (p) => turns(p, 2200, [-14, 10, -14, 10, -8], at(146, 150))),
      ...one(svg, "head", (h) => turns(h, 2200, [7, 7, -3], at(180, 116))),
      ...one(svg, "tail", (t) => turns(t, 2200, [12, -8, 12, -6], at(224, 150))),
    ],
  },

  /** The dog, the rabbit and the cat look out of the window of the shelter. */
  petwindow: {
    sound: "hop",
    quiet: (svg) => [
      ...sky(svg),
      ...one(svg, "puppy", (p) => blink(p, [-12.5, 13.5], 4300)),
      ...one(svg, "rabbit", (r) => blink(r, [-11.5, 12.5], 5200)),
      ...one(svg, "cat", (c) => blink(c, [-13.5, 14.5], 4800)),
      ...one(svg, "heart", (h) => swell(h, 2600, 1.05)),
    ],
    tap: (svg) => [
      ...one(svg, "puppy", (p) => peek(p, 8, 6, 0, at(124, 186))),
      ...one(svg, "cat", (c) => peek(c, 8, -6, 420, at(238, 186))),
      ...one(svg, "rabbit", (r) => peek(r, 9, 5, 840, at(180, 190))),
      ...one(svg, "ears", (e) => {
        const [l, r] = sides(e);
        return [...l.map((x) => turns(x, 900, [-9, 4], at(-9, -18), 1000)), ...r.map((x) => turns(x, 900, [9, -4], at(9, -18), 1000))];
      }),
      ...one(svg, "heart", (h) => go(h, 2300, ["scale(1)", "scale(1.12)", "scale(1)", "scale(1.12)", "scale(1)"])),
    ],
  },

  /** The dog and the cat look forward to their food. */
  petbowl: {
    sound: "thump",
    quiet: (svg) => [
      ...one(svg, "puppy", (p) => blink(p, [-12.5, 13.5], 4400)),
      ...one(svg, "cat", (c) => blink(c, [-13.5, 14.5], 5000)),
      ...one(svg, "tail", (t, i) => sway(t, i ? 8 : 14, i ? 2200 : 700, i ? at(276, 190) : at(82, 190))),
    ],
    tap: (svg) => [
      ...one(svg, "puppy", (p) => turns(p, 2400, [15, 10, 15, 10, 15], at(114, 118))),
      ...one(svg, "cat", (c) => turns(c, 2400, [-15, -10, -15, -10, -15], at(248, 128), 150)),
      ...one(svg, "food", (f) => toss(f, 7, 300)),
      ...one(svg, "ball", (b) => hop(b, 14, at(326, 209), 700)),
    ],
  },

  firefighter: person("bell", (svg) => one(svg, "hat", (h) => go(h, 1500, ["translateY(0)", "translateY(-7px)", "translateY(-7px)", "translateY(0)"], { delay: 600 }))),
  nurse: person("chime", (svg) => one(svg, "clipboard", (c) => turns(c, 1800, [-5, 4, -3], at(126, 196), 200)), (svg) => breeze(svg, "plant", 1.4)),
  officer: person("hop", (svg) => one(svg, "bear", (b) => turns(b, 2200, [-9, 8, -9, 8], at(120, 206), 150))),

  /** The teddy dances for the child in the bed. */
  hospitalbed: {
    sound: "chime",
    quiet: (svg) => [...blink(find(svg, "child")[0], [132.2, 154.2], 4600), ...one(svg, "balloon", (b) => sway(b, 6, 3200, at(302, 128))), ...one(svg, "blanket", (b) => sway(b, 0.6, 2600, at(292, 170)))],
    tap: (svg) => [
      ...one(svg, "teddy", (t) => turns(t, 2300, [-10, 10, -10, 10, -6], at(222, 150))),
      ...one(svg, "arm", (a) => turns(a, 2300, [-5, 5, -5, 5, -3], at(172, 140))),
      ...one(svg, "balloon", (b) => turns(b, 2300, [8, -7, 5], at(302, 128), 100)),
    ],
  },
};
