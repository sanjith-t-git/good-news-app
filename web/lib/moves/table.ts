// Food, kitchens and winter evenings.

import { holding } from "../living-parts";
import { at, blink, find, flurry, go, hop, idle, pieces, still, steam, sway, toss, turns, twinkle, type Theme } from "./tools";

const loose = (svg: SVGSVGElement, part: string, high: number, delay = 0, turn = 0) => find(svg, part).map((p) => toss(p, high, delay, turn));

export const TABLE: Theme = {
  /** The parcels hop and lift their lids, and the star on the tree turns. */
  gifts: {
    sound: "chime",
    quiet: (svg) => [
      ...flurry(svg),
      ...find(svg, "star").map((s) => idle(s, [{ transform: "scale(0.94)" }, { transform: "scale(1.08)" }], 1500)),
      ...pieces(svg, "baubles").map((b, i) => idle(b, [{ opacity: 1 }, { opacity: 0.55 }], 1100 + i * 210)),
    ],
    tap: (svg) => [
      ...find(svg, "lid").map((l, i) => toss(l, 15, 200 + [0, 620, 310][i], i === 1 ? 7 : -7, 1300)),
      ...find(svg, "gift").map((g, i) => hop(g, 5, "50% 100%", [0, 620, 310][i])),
      ...find(svg, "star").map((s) => turns(s, 2300, [90, 180, 90], "50% 50%")),
    ],
  },

  /** The fruit and the bread jump in the basket. */
  basket: {
    sound: "hop",
    quiet: (svg) => find(svg, "carrot").map((c) => sway(c, 4, 2300, at(210, 128))),
    tap: (svg) => [
      ...loose(svg, "apple", 32, 0, -20),
      ...find(svg, "bread").map((b) => turns(b, 1500, [-7, 6, -3], at(161, 118), 180)),
      ...find(svg, "piece").map((p, i) => toss(p, 34 - i * 4, 380 + i * 200, 20)),
      ...loose(svg, "carrot", 14, 260, 9),
    ],
  },

  /** The stockings swing on the mantel. */
  stockings: {
    sound: "chime",
    quiet: (svg) => [...find(svg, "stocking").map((s, i) => sway(s, 2, 2300 + i * 340, "50% 0%")), ...pieces(svg, "berries").map((b, i) => idle(b, [{ opacity: 1 }, { opacity: 0.6 }], 1200 + i * 190))],
    tap: (svg) => find(svg, "stocking").map((s, i) => turns(s, 2700, [-13, 11, -8, 5, -2], "50% 0%", i * 200)),
  },

  /** The snowman lifts his hat and waves. */
  snowman: {
    sound: "hum",
    quiet: (svg) => [...flurry(svg), ...blink(svg, [169.6, 191.6], 4600), ...find(svg, "scarf").map((s) => sway(s, 1.6, 2100, at(180, 122)))],
    tap: (svg) => {
      const [left, right] = find(svg, "arm");
      return [
        ...find(svg, "hat").map((h) => go(h, 2900, ["translate(0, 0) rotate(0deg)", "translate(-5px, -17px) rotate(-14deg)", "translate(-5px, -17px) rotate(-11deg)", "translate(0, 0) rotate(0deg)"], { around: at(150, 74), when: [0, 0.28, 0.62, 1] })),
        turns(right, 2900, [-30, -6, -30, -6, -26], at(219, 138)),
        turns(left, 2900, [13, 13, 6], at(141, 138)),
      ];
    },
  },

  /** The baubles swing on the branch. */
  ornaments: {
    sound: "chime",
    quiet: (svg) => find(svg, "ornament").map((o, i) => sway(o, 2.6, 2300 + i * 310, "50% 0%")),
    tap: (svg) => find(svg, "ornament").map((o, i) => turns(o, 3000, [i % 2 ? 11 : -11, i % 2 ? -9 : 9, i % 2 ? 6 : -6, i % 2 ? -3 : 3], "50% 0%", i * 120)),
  },

  /** The wreath swings on the door. */
  wreath: {
    sound: "bell",
    quiet: (svg) => {
      holding(svg, "wreath", "bow");
      return [...find(svg, "bow").map((b) => sway(b, 2.4, 2300, at(180, 152))), ...pieces(svg, "berries").map((b, i) => idle(b, [{ transform: "scale(1)" }, { transform: "scale(1.14)" }], 1300 + i * 190))];
    },
    tap: (svg) => [turns(holding(svg, "wreath", "bow"), 2900, [-6, 5, -3.5, 2], at(180, 30)), ...find(svg, "bow").map((b) => turns(b, 2900, [9, -8, 5, -3], at(180, 152), 120))],
  },

  /** The bell rings, and two coins drop into the kettle. */
  kettle: {
    sound: "bells",
    quiet: (svg) => [...flurry(svg), ...find(svg, "sign").map((s) => sway(s, 1.4, 2500, at(180, 28)))],
    tap: (svg) => [
      ...find(svg, "bell").map((b) => turns(b, 2400, [-17, 17, -15, 15, -9, 5], at(282, 134))),
      ...pieces(svg, "coins").map((c, i) => toss(c, 24 - i * 5, 200 + i * 260, 40)),
      ...find(svg, "kettle").map((k) => turns(k, 1500, [2, -2, 1], at(180, 62), 760)),
    ],
  },

  /** The marshmallows bob in the cocoa, and the cookie rolls over to look. */
  cocoa: {
    sound: "hop",
    quiet: (svg) => steam(svg),
    tap: (svg) => [
      ...pieces(svg, "marshmallows").map((m, i) => toss(m, 17, i * 230, i % 2 ? 24 : -24)),
      ...find(svg, "cookie").map((c) => go(c, 2400, ["translateX(0) rotate(0deg)", "translateX(-36px) rotate(-103deg)", "translateX(-36px) rotate(-103deg)", "translateX(0) rotate(0deg)"], { when: [0, 0.4, 0.58, 1] })),
    ],
  },

  /** The mittens clap. */
  mittens: {
    sound: "pat",
    quiet: (svg) => [...flurry(svg), ...find(svg, "mitten").map((m, i) => sway(still(m), 2, 2300, i ? at(232, 84) : at(128, 84)))],
    tap: (svg) => find(svg, "mitten").map((m, i) => turns(m, 2100, [5, -14, 5, -14, 5, -14].map((a) => (i ? -a : a)), i ? at(232, 84) : at(128, 84))),
  },

  /** A light runs along the strings. */
  lights: {
    sound: "chime",
    quiet: (svg) => twinkle(svg),
    tap: (svg) =>
      find(svg, "bulb").map((b, i) => {
        const row = i % 6;
        return go(b, 1500, ["scale(1)", "scale(0.94)", "scale(1.22)", "scale(1)"], { around: "50% 0%", delay: row * 210 + (i > 5 ? 330 : 0), when: [0, 0.3, 0.6, 1], seen: [1, 0.4, 1, 1] });
      }),
  },

  /** The cans jump in their box. */
  cans: {
    sound: "hop",
    quiet: (svg) => find(svg, "can").map((c, i) => sway(c, 1.2, 2300 + i * 300, "50% 100%")),
    tap: (svg) => find(svg, "can").map((c, i) => toss(c, 36 - (i === 1 ? 8 : 0), [0, 440, 220][i], [-7, 5, 7][i])),
  },

  /** The spoon stirs the soup. */
  soup: {
    sound: "stir",
    quiet: (svg) => [...steam(svg), ...find(svg, "piece").map((p, i) => idle(p, [{ transform: "translate(-1.5px, 0.8px)" }, { transform: "translate(1.5px, -0.8px)" }], 1700 + i * 300))],
    tap: (svg) => {
      const round = [[0, 0], [-26, 5], [-68, 3], [-90, -2], [-52, -6], [-14, -3], [-26, 5], [-68, 3], [-90, -2], [-52, -6], [0, 0]];
      return [
        ...find(svg, "ladle").map((l) => go(l, 3400, round.map(([x, y]) => `translate(${x}px, ${y}px) rotate(${(x * 0.22).toFixed(1)}deg)`), { around: at(214, 92), ease: "linear" })),
        ...find(svg, "piece").map((p, i) => go(p, 3400, ["translate(0, 0)", [18, -14, -30][i], [34, 12, -58][i], [10, -22, -12][i], "translate(0, 0)"].map((x) => (typeof x === "string" ? x : `translate(${x}px, ${[3, -3, -2][i]}px)`)))),
      ];
    },
  },

  /** The loaf rises, and the slice tips over and back. */
  bread: {
    sound: "rise",
    quiet: (svg) => find(svg, "wheat").map((w) => sway(w, 4, 2500, at(84, 154))),
    tap: (svg) => [
      ...find(svg, "loaf").map((l) => go(l, 2600, ["scale(1, 1)", "scale(0.95, 0.66)", "scale(0.95, 0.66)", "scale(1.02, 1.08)", "scale(1, 1)"], { around: at(180, 158), when: [0, 0.2, 0.28, 0.8, 1] })),
      ...find(svg, "slices").map((s) => turns(s, 1500, [13, -5, 2], at(292, 160), 1300)),
      ...find(svg, "wheat").map((w) => turns(w, 2600, [-9, 7, -4], at(84, 154))),
    ],
  },

  /** The table is laid: the fruit jumps, the jug tips and the flags flutter. */
  table: {
    sound: "hop",
    quiet: (svg) => pieces(svg, "garland").slice(1).map((f, i) => sway(f, 9, 1500 + i * 190, "50% 0%")),
    tap: (svg) => [
      ...find(svg, "bowl").flatMap((b) => ([...b.children] as Element[]).slice(1).map((c, i) => toss((c.classList.contains("fold") ? c.firstElementChild : c) as SVGGraphicsElement, 26, i * 200, 20))),
      ...find(svg, "pie").map((p) => hop(p, 7, at(180, 160), 420)),
      ...find(svg, "jug").map((j) => turns(j, 1800, [-15, -15, 4], at(240, 152), 620)),
      ...pieces(svg, "garland").slice(1).map((f, i) => turns(f, 1900, [24, -20, 14, -8], "50% 0%", i * 110)),
    ],
  },

  /** The vegetables jump in the crate. */
  crate: {
    sound: "hop",
    quiet: (svg) => [...find(svg, "beetleaves").map((b) => sway(b, 4, 2300, at(138, 106)))],
    tap: (svg) => [
      ...["beetleaves", "beet"].flatMap((p) => find(svg, p).map((b) => go(b, 900, ["translateY(0)", "translateY(-15px)", "translateY(0)", "translateY(-2px)", "translateY(0)"], { when: [0, 0.4, 0.74, 0.87, 1] }))),
      ...find(svg, "carrot").map((c) => go(c, 1100, ["scaleY(1) rotate(0deg)", "scaleY(0.9) rotate(0deg)", "scaleY(1.17) rotate(4deg)", "scaleY(1) rotate(0deg)"], { around: at(178, 122), delay: 200 })),
      ...loose(svg, "tomato", 28, 420, 26),
      ...loose(svg, "cucumber", 12, 640, 9),
    ],
  },
};

