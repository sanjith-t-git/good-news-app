// Everyday good news: a baby, a cake, sport, science and helping hands, and three animals of the wood.

import { act, at, beat, blink, breeze, evenly, find, go, idle, pieces, sides, sky, still, sway, swell, turns, twinkle, whole, type Theme } from "./tools";

type Part = SVGGraphicsElement;

const one = (svg: Element, part: string, move: (el: Part, i: number) => Animation | Animation[]) => find(svg, part).flatMap(move);
const flat = (n: number) => Math.round(n * 100) / 100;

/** Each pair of the double helix is one step further round than the one before it. */
const HELIX = { first: 0.42, step: 0.62, wide: 52 };
/** The middle of the big wheel, and how far out its cabins hang. */
const BIG = { x: 180, y: 98, out: 76, first: Math.PI / 8 };
const round = (i: number, further = 0) => BIG.first + (i * Math.PI) / 4 + further;
const hung = (i: number) => at(flat(BIG.x + BIG.out * Math.cos(round(i))), flat(BIG.y + BIG.out * Math.sin(round(i))));

const runs = (svg: Element, ms: number): Animation[] =>
  one(svg, "runner", (r, n) => {
    const way = n ? -1 : 1;
    return [
      ...one(r, "leg", (l, i) => turns(l, ms, i ? [24, -16, 24, -16] : [-24, 16, -24, 16], at(i ? 4 : 0, -42), n * 90)),
      ...one(r, "arm", (a, i) => turns(a, ms, i ? [-22, 18, -22, 18] : [22, -18, 22, -18], at(4, -86), n * 90)),
      ...one(r, "head", (h) => turns(h, ms, [4 * way, -3 * way, 4 * way], at(4, -100))),
      go(r, ms, [0, -5, 0, -5, 0, -5, 0, -5, 0].map((y) => `translateY(${y}px)`), { delay: n * 90 }),
    ];
  });

const forest = (svg: Element) => pieces(svg, "falling").map((l, i) => idle(still(l), [{ transform: "translate(-3px, -4px) rotate(-9deg)" }, { transform: "translate(4px, 6px) rotate(10deg)" }], 2500 + i * 430));

export const EVERYDAY: Theme = {
  /** The baby crawls after the duck, which rolls away a little. */
  baby: {
    sound: "hop",
    quiet: (svg) => one(svg, "head", (h) => [...blink(h, [134.8, 158.8], 4500), sway(h, 2, 2900, at(190, 134))]),
    tap: (svg) => [
      ...one(svg, "leg", (l, i) => turns(l, 2300, i ? [-13, 11, -13, 11] : [13, -11, 13, -11], at(i ? 252 : 264, 156))),
      ...one(svg, "arm", (a, i) => turns(a, 2300, i ? [16, -10, 16, -10] : [-16, 10, -16, 10], at(i ? 206 : 190, 150))),
      ...one(svg, "head", (h) => turns(h, 2300, [-5, 4, -5, 4], at(190, 134))),
      ...one(svg, "duck", (d) => go(d, 2300, ["translateX(0)", "translateX(-13px)", "translateX(-13px)", "translateX(0)"], { when: [0, 0.35, 0.6, 1] })),
    ],
  },

  /** The candles go out and light up again. */
  cake: {
    sound: "whoosh",
    quiet: (svg) => one(svg, "flame", (f, i) => idle(f, [{ transform: "scale(1, 1) rotate(-4deg)" }, { transform: "scale(0.9, 1.14) rotate(4deg)" }], 420 + i * 90, "50% 100%")),
    tap: (svg) => [
      ...one(svg, "flame", (f, i) => go(f, 2600, ["scale(1)", "skewX(-24deg) scale(1, 0.7)", "skewX(-34deg) scale(0.1)", "scale(0.1)", "scale(1.2)", "scale(1)"], { around: "50% 100%", delay: i * 130, when: [0, 0.12, 0.2, 0.62, 0.8, 1], seen: [1, 1, 0, 0, 1, 1] })),
      ...one(svg, "slice", (s) => turns(s, 900, [-5, 4], at(306, 196), 1500)),
    ],
  },

  /** The double helix turns, and a tap sends a wave along it. */
  dna: {
    sound: "twinkle",
    quiet: (svg) =>
      one(svg, "pair", (p, i) => {
        const from = HELIX.first + i * HELIX.step;
        const [rung, ...ends] = pieces(p.parentElement!, "pair").slice(i * 3, i * 3 + 3);
        const how = { duration: 9000, iterations: Infinity };
        const turn = (k: number) => Math.cos(from + 2 * Math.PI * k);
        return [
          act(rung, evenly(25, (k) => ({ transform: `scaleY(${flat(turn(k) / Math.cos(from))})` })), how, at(0, 110)),
          ...ends.map((e, n) => act(e, evenly(25, (k) => ({ transform: `translateY(${flat((n ? 1 : -1) * HELIX.wide * (turn(k) - Math.cos(from)))}px)` })), how)),
        ];
      }),
    tap: (svg) => one(svg, "pair", (p, i) => go(p, 1100, ["translateY(0)", "translateY(-15px)", "translateY(9px)", "translateY(0)"], { delay: i * 110 })),
  },

  /** The big wheel goes round once, and its cabins stay upright. */
  ferriswheel: {
    sound: "chime",
    quiet: (svg) => [
      ...twinkle(svg),
      ...one(svg, "cabin", (c, i) => sway(still(c.firstElementChild as Part), 9, 1900 + (i % 3) * 260, hung(i))),
      ...pieces(svg, "lights").map((l, i) => idle(l, [{ opacity: 1 }, { opacity: 0.4 }], 700 + (i % 2) * 260)),
    ],
    tap: (svg) => {
      const angles = Array.from({ length: 25 }, (_, i) => 2 * Math.PI * (i / 24) ** 2 * (3 - i / 12));
      return [
        ...one(svg, "rim", (r) => go(r, 5200, angles.map((a) => `rotate(${flat((a * 180) / Math.PI)}deg)`), { around: at(BIG.x, BIG.y), ease: "linear" })),
        ...one(svg, "cabin", (c, i) => {
          const from = round(i);
          const place = (a: number) => `translate(${flat(BIG.out * (Math.cos(from + a) - Math.cos(from)))}px, ${flat(BIG.out * (Math.sin(from + a) - Math.sin(from)))}px)`;
          return go(c, 5200, angles.map(place), { ease: "linear" });
        }),
      ];
    },
  },

  /** Grandmother knits on. */
  granny: {
    sound: "ticks",
    quiet: (svg) => one(svg, "head", (h) => [...blink(h, [168, 194], 4900), sway(h, 1.6, 3300, at(180, 126))]),
    tap: (svg) => [
      ...one(svg, "hand", (h, i) => turns(h, 2300, i ? [-6, 5, -6, 5, -6, 5] : [6, -5, 6, -5, 6, -5], at(i ? 224 : 136, 146))),
      ...one(svg, "yarn", (y) => turns(y, 2300, [-50, -90, -130, -60], at(56, 192))),
      ...one(svg, "head", (h) => turns(h, 2300, [3, 3, -3], at(180, 126))),
    ],
  },

  /** Everybody waves, and the heart beats. */
  hands: {
    sound: "rise",
    quiet: (svg) => [...one(svg, "hand", (h, i) => sway(h, 2.4, 2500 + i * 310, "50% 100%")), ...one(svg, "heart", (h) => swell(h, 2600, 1.05))],
    tap: (svg) => [
      ...one(svg, "hand", (h, i) => turns(h, 2300, i % 2 ? [8, -7, 8, -7] : [-8, 7, -8, 7], "50% 100%", i * 70)),
      ...one(svg, "heart", (h) => beat(h, 2300, 3)),
    ],
  },

  /** The hedgehog trots through the leaves and sniffs. */
  hedgehog: {
    sound: "sweep",
    quiet: (svg) => [...forest(svg), ...one(svg, "head", (h) => [...blink(h, [112.8], 4400), sway(h, 2.4, 2300, at(150, 156))])],
    tap: (svg) => [
      ...one(svg, "leg", (l, i) => turns(l, 2300, i % 3 ? [-15, 15, -15, 15] : [15, -15, 15, -15], at([150, 226, 166, 242][i], 170))),
      ...one(svg, "head", (h) => turns(h, 2300, [-7, 4, -7, 4], at(150, 156))),
      ...one(svg, "leaf", (l) => go(l, 1500, ["translateY(0) rotate(0deg)", "translateY(-20px) rotate(-30deg)", "translateY(0) rotate(0deg)"], { delay: 350 })),
    ],
  },

  /** The owl tilts its head and lifts its wings. */
  owl: {
    sound: "wings",
    quiet: (svg) => [...twinkle(svg), ...one(svg, "head", (h) => [...blink(h, [161, 201], 4300), sway(h, 2, 3500, at(180, 112))])],
    tap: (svg) => [
      ...one(svg, "head", (h) => go(h, 2400, [0, -17, -17, 15, 15, 0].map((a) => `rotate(${a}deg)`), { around: at(180, 92), when: [0, 0.18, 0.4, 0.6, 0.82, 1] })),
      ...one(svg, "wings", (w) => {
        const [l, r] = sides(w);
        return [...l.map((x) => turns(x, 1800, [24, 4, 24, 4], at(134, 96), 300)), ...r.map((x) => turns(x, 1800, [-24, -4, -24, -4], at(226, 96), 300))];
      }),
    ],
  },

  /** The two run on the spot. */
  runner: {
    sound: "hooves",
    quiet: (svg) => one(svg, "runner", (r, i) => [...blink(r, [12.5], 4100 + i * 800), ...one(r, "head", (h) => sway(h, 2.4, 2500 + i * 300, at(4, -100)))]),
    tap: (svg) => runs(svg, 2400),
  },

  /** The parachute sinks and swings, and the wind lifts it again. */
  skydiver: {
    sound: "breeze",
    quiet: (svg) => [...sky(svg), ...one(svg, "jumper", (j) => sway(j, 3, 3300, at(180, 20))), ...one(svg, "jumper", (j) => blink(j, [174.4, 186.4], 4600))],
    tap: (svg) => {
      const far = whole(svg) ? 1 : 0.4;
      return [
        ...one(svg, "jumper", (j) => go(j, 3400, ["translate(0, 0) rotate(0deg)", `translate(${-34 * far}px, ${8 * far}px) rotate(11deg)`, `translate(${30 * far}px, ${13 * far}px) rotate(-10deg)`, `translate(${-12 * far}px, ${5 * far}px) rotate(5deg)`, "translate(0, 0) rotate(0deg)"], { around: at(180, 60) })),
        ...one(svg, "leg", (l, i) => turns(l, 3400, i ? [-22, 16, -22, 16, -10] : [22, -16, 22, -16, 10], at(i ? 187 : 174, 176))),
      ];
    },
  },

  /** The squirrel nibbles at its acorn. */
  squirrel: {
    sound: "munch",
    quiet: (svg) => [...breeze(svg, "leaves", 3, "50% 0%"), ...one(svg, "head", (h) => [...blink(h, [157], 4200), sway(h, 2, 2700, at(178, 110))]), ...one(svg, "tail", (t) => sway(t, 5, 2300, at(218, 184)))],
    tap: (svg) => [
      ...[...find(svg, "acorn"), ...find(svg, "paw")].map((p) => go(p, 2200, ["translate(0, 0)", "translate(3px, -26px)", "translate(3px, -23px)", "translate(3px, -26px)", "translate(3px, -23px)", "translate(0, 0)"], { when: [0, 0.2, 0.36, 0.52, 0.72, 1] })),
      ...one(svg, "head", (h) => turns(h, 2200, [-5, -1, -5, -1, -5], at(178, 110))),
      ...one(svg, "tail", (t) => turns(t, 2200, [9, -6, 9, -4], at(218, 184))),
    ],
  },

  /** The player throws the ball through the hoop. */
  wheelchair: {
    sound: "thump",
    quiet: (svg) => one(svg, "head", (h) => [...blink(h, [113, 137], 4600), sway(h, 2, 3000, at(119, 90))]),
    tap: (svg) => {
      const court = whole(svg);
      const throws = court
        ? go(find(svg, "ball")[0], 3000, ["translate(0, 0) rotate(0deg)", "translate(-8px, 12px) rotate(-20deg)", "translate(40px, -36px) rotate(120deg)", "translate(76px, 14px) rotate(220deg)", "translate(74px, 138px) rotate(300deg)", "translate(44px, 96px) rotate(200deg)", "translate(12px, 60px) rotate(90deg)", "translate(0, 0) rotate(0deg)"], { when: [0, 0.12, 0.27, 0.4, 0.58, 0.7, 0.84, 1] })
        : go(find(svg, "ball")[0], 1500, ["translateY(0) rotate(0deg)", "translateY(6px) rotate(0deg)", "translateY(-22px) rotate(180deg)", "translateY(0) rotate(360deg)"], { when: [0, 0.18, 0.55, 1] });
      return [
        throws,
        ...one(svg, "arm", (a) => turns(a, 1500, [-14, 20, 6], at(140, 110))),
        ...one(svg, "head", (h) => turns(h, 1700, [-4, 5, 5], at(119, 90))),
        ...one(svg, "net", (n) => go(n, 700, ["scaleY(1)", "scaleY(1.5)", "scaleY(1)"], { around: "50% 0%", delay: 1150 })),
        ...one(svg, "wheel", (w) => turns(w, 1700, [-14, 10], at(124, 158))),
      ];
    },
  },
};
