// Woods, flowers, weather and the night sky.

import { act, at, beat, breeze, find, fold, go, heave, idle, pieces, regrow, sky, spin, still, sway, turns, twinkle, whole, type Theme } from "./tools";

const TURBINES = [at(108, 76), at(262, 76), at(184, 56)];
const BELLS = [at(135, 104), at(230, 86), at(156, 48), at(217, 38), at(188, 38)];
const HEADS = [at(110, 104), at(252, 100), at(180, 76)];
const BLOSSOMS = [at(140, 82), at(220, 80), at(180, 54), at(174, 100), at(206, 112)];

export const NATURE: Theme = {
  /** A wind goes through the trees, one after the other. */
  forest: {
    sound: "breeze",
    quiet: (svg) => [...sky(svg), ...breeze(svg, "tree", 1.4), ...pieces(svg, "river").slice(1).map((r) => idle(r, [{ transform: "translate(0, 0)", opacity: 1 }, { transform: "translate(-3px, 6px)", opacity: 0.5 }], 2100))],
    tap: (svg) => [
      ...find(svg, "tree").map((t, i) => turns(t, 2600, [9, 4, 8, -4, 2], "50% 100%", i * 190)),
      ...find(svg, "trees").map((t) => go(t, 2600, ["skewX(0deg)", "skewX(-5deg)", "skewX(1.4deg)", "skewX(0deg)"], { around: "50% 100%", delay: 120 })),
      ...find(svg, "cloud").map((c) => go(fold(c), 3400, ["translateX(0)", "translateX(26px)", "translateX(0)"])),
    ],
  },

  /** The wind freshens and the blades turn faster. */
  turbines: {
    sound: "breeze",
    quiet: (svg) => [...sky(svg), ...find(svg, "blades").map((b, i) => spin(b, 9000 + i * 1300, TURBINES[i]))],
    tap: (svg) => find(svg, "blades").map((b, i) => go(b, 3800, ["rotate(0deg)", "rotate(720deg)"], { around: TURBINES[i], delay: i * 130, ease: "cubic-bezier(0.45, 0, 0.3, 1)" })),
  },

  /** The can tips, the water falls and the flowers grow. */
  garden: {
    sound: "drops",
    quiet: (svg) => [
      ...sky(svg),
      ...pieces(svg, "drops").map((d, i) =>
        act(still(d), [{ transform: "translate(5px, -16px)", opacity: 0 }, { transform: "none", opacity: 1, offset: 0.4 }, { transform: "translate(-8px, 34px)", opacity: 0 }], { duration: 1500, iterations: Infinity, delay: -600 - i * 300 }),
      ),
      ...find(svg, "bloom").map((b, i) => sway(b, 8, 1900 + i * 300, "50% 50%")),
    ],
    tap: (svg) => [
      ...find(svg, "wateringcan").map((w) => turns(w, 3000, [-11, -8, -12, -9, -11], at(198, 112))),
      ...find(svg, "bloom").map((b, i) => go(b, 2600, ["translateY(0) scale(1)", "translateY(2px) scale(0.8)", "translateY(-5px) scale(1.5)", "translateY(-3px) scale(1.35)", "translateY(0) scale(1)"], { delay: 300 + [0, 420, 210][i], when: [0, 0.2, 0.5, 0.75, 1] })),
    ],
  },

  /** The telescope follows a comet across the sky. */
  telescope: {
    sound: "twinkle",
    quiet: (svg) => [...twinkle(svg), ...find(svg, "comet").map((c) => idle(c, [{ transform: "translate(0, 0)" }, { transform: "translate(4px, -1.6px)" }], 2400))],
    tap: (svg) => [
      ...find(svg, "tube").map((t) => turns(t, 4000, [13, -7, -26, -12], at(80, 84))),
      // It fades, comes in again from the edge of the sky and stops where it was.
      ...find(svg, "comet").map((c) => go(c, 4000, ["translate(0, 0)", "translate(0, 0)", "translate(98px, -42px)", "translate(98px, -42px)", "translate(0, 0)"], { when: [0, 0.17, 0.18, 0.26, 1], seen: [1, 0, 0, 1, 1] })),
    ],
  },

  /** The dish turns to the star, and its signal comes down in waves. */
  dish: {
    sound: "beep",
    quiet: (svg) => [...twinkle(svg), ...find(svg, "star").map((s) => idle(s, [{ transform: "scale(0.9)" }, { transform: "scale(1.08)" }], 1600)), ...find(svg, "signal").map((s) => idle(s, [{ opacity: 1 }, { opacity: 0.45 }], 1300))],
    tap: (svg) => [
      ...find(svg, "dish").map((d) => turns(d, 3200, [-17, -17, 8, 5], at(174, 146))),
      ...find(svg, "star").map((s) => turns(s, 3200, [45, 90, 45], "50% 50%")),
      ...find(svg, "signal").map((s) => go(s, 3200, [0, 1, 2].flatMap(() => ["translate(0, 0)", "translate(-13px, 11px)", "translate(12px, -10px)"]).concat("translate(0, 0)"), { when: [0, 0.2, 0.2001, 0.33, 0.53, 0.5301, 0.66, 0.86, 0.8601, 1], seen: [1, 0, 0, 1, 0, 0, 1, 0, 0, 1], ease: "linear" })),
    ],
  },

  /** The plant shrinks to a shoot and grows up again. */
  sprout: {
    sound: "rise",
    quiet: (svg) => [...sky(svg), ...find(svg, "plant").map((p) => sway(p, 3, 2700, at(180, 120)))],
    tap: (svg) => [...find(svg, "plant").map((p) => regrow(p, 2900, at(180, 120), 0, 0.12)), ...pieces(svg, "plant").slice(1).map((l, i) => turns(l, 1500, [i % 2 ? -9 : 9, i % 2 ? 5 : -5], [at(180, 92), at(180, 82), at(180, 66)][i], 1600 + i * 130))],
  },

  /** The spade digs, and the leaves open from the bottom to the top. */
  sapling: {
    sound: "rise",
    quiet: (svg) => [...sky(svg), ...find(svg, "sapling").map((s) => sway(s, 2, 2900, at(180, 188)))],
    tap: (svg) => {
      const base = [at(180, 142), at(180, 132), at(180, 116), at(180, 106), at(180, 94), at(180, 92)];
      return [
        ...pieces(svg, "sapling").slice(1).map((l, i) => regrow(l, 1900, base[i], i * 170, 0.1)),
        ...find(svg, "spade").map((s) => go(s, 2200, ["translate(0, 0) rotate(0deg)", "translate(2px, -16px) rotate(4deg)", "translate(-3px, 5px) rotate(-3deg)", "translate(2px, -12px) rotate(9deg)", "translate(0, 0) rotate(0deg)"], { around: at(246, 176) })),
      ];
    },
  },

  /** The sunflowers turn their faces to the sun. */
  sunflowers: {
    sound: "breeze",
    quiet: (svg) => [...sky(svg), ...find(svg, "sunflower").map((f, i) => sway(f, 2.6, 2700 + i * 420, [at(110, 200), at(252, 200), at(180, 200)][i]))],
    // Twelve petals: two petals further looks the same as before.
    tap: (svg) => find(svg, "head").map((h, i) => go(h, 2800, ["rotate(0deg) scale(1)", "rotate(34deg) scale(1.1)", "rotate(60deg) scale(1)"], { around: HEADS[i], delay: i * 180 })),
  },

  /** The flowers in the vase bloom one after the other. */
  flowers: {
    sound: "chime",
    quiet: (svg) => find(svg, "flower").map((f, i) => sway(f, 5, 2300 + i * 290, at(180, 140))),
    // Six petals: one petal further looks the same as before.
    tap: (svg) => find(svg, "flower").map((f, i) => go(f, 1700, ["rotate(0deg) scale(1)", "rotate(10deg) scale(0.78)", "rotate(44deg) scale(1.14)", "rotate(60deg) scale(1)"], { around: BLOSSOMS[i], delay: [0, 420, 210, 630, 840][i], when: [0, 0.25, 0.65, 1] })),
  },

  /** The sun goes down behind the mountains and rises again. */
  mountains: {
    sound: "breeze",
    quiet: (svg) => find(svg, "sun").map((s) => idle(s, [{ transform: "scale(1)" }, { transform: "scale(1.05)" }], 2600)),
    tap: (svg) =>
      whole(svg)
        ? find(svg, "sun").map((s) => go(s, 4000, ["translate(0, 0)", "translate(34px, 104px)", "translate(-92px, 104px)", "translate(-52px, 8px)", "translate(0, 0)"], { when: [0, 0.36, 0.37, 0.76, 1] }))
        : find(svg, "near").map((n) => regrow(n, 2000, at(175, 190), 0, 0.7)),
  },

  /** The rainbow draws itself again, from the outside in. */
  rainbow: {
    sound: "chime",
    quiet: (svg) => [...sky(svg), ...find(svg, "rainbow").map((r) => idle(r, [{ opacity: 1 }, { opacity: 0.86 }], 2300))],
    tap: (svg) =>
      pieces(svg, "rainbow").map((band, i) =>
        whole(svg)
          ? go(band, 2700, ["rotate(0deg)", "rotate(180deg)", "rotate(-180deg)", "rotate(0deg)"], { around: at(180, 176), delay: i * 150, when: [0, 0.36, 0.3601, 1], ease: ["cubic-bezier(0.5, 0, 0.9, 0.7)", "steps(1, end)", "cubic-bezier(0.2, 0.5, 0.35, 1)"] })
          : go(band, 1900, ["scale(1)", "scale(0.9)", "scale(1.03)", "scale(1)"], { around: at(180, 176), delay: i * 150, seen: [1, 0, 1, 1] }),
      ),
  },

  /** The moons go once around the planet, and its ring tips. */
  planet: {
    sound: "twinkle",
    quiet: (svg) => [...twinkle(svg), ...["planet", "ring"].flatMap((p) => find(svg, p)).map((p) => idle(p, [{ transform: "translateY(-2px)" }, { transform: "translateY(2px)" }], 2900))],
    tap: (svg) => [
      ...find(svg, "moon").map((m, i) => go(m, 4200, ["rotate(0deg)", `rotate(${i ? -360 : 360}deg)`], { around: at(180, 110), ease: "cubic-bezier(0.45, 0, 0.35, 1)" })),
      ...find(svg, "ring").map((r) => turns(r, 4200, [9, -7, 4], at(180, 110))),
      ...find(svg, "planet").map((p) => turns(p, 4200, [-7, 5, -3], at(180, 110))),
    ],
  },

  /** The galaxy turns once. It is seen from the side, so it is made round, turned and made flat again. */
  galaxy: {
    sound: "twinkle",
    quiet: (svg) => twinkle(svg),
    tap: (svg) => find(svg, "spiral").map((s) => go(s, 4400, [0, 180, 360].map((a) => `scale(1, 0.62) rotate(${a}deg) scale(1, 1.6129)`), { around: at(180, 108), ease: ["cubic-bezier(0.5, 0, 0.7, 0.6)", "cubic-bezier(0.3, 0.4, 0.5, 1)"] })),
  },

  /** The bellflowers ring. */
  wildflower: {
    sound: "chime",
    quiet: (svg) => [...sky(svg), ...find(svg, "bell").map((b, i) => sway(b, 5, 2100 + i * 260, BELLS[i]))],
    tap: (svg) => find(svg, "bell").map((b, i) => turns(b, 2300, [17, -15, 12, -9, 5], BELLS[i], [0, 420, 140, 300, 210][i])),
  },

  /** The heart beats. */
  heart: {
    sound: "thump",
    quiet: (svg) => [...find(svg, "heart").map((h) => idle(h, [{ transform: "scale(1)" }, { transform: "scale(1.025)" }], 1100, at(180, 112))), ...breeze(svg, "leaves", 3)],
    tap: (svg) => find(svg, "heart").map((h) => beat(h, 2600, 3, at(180, 112))),
  },

  /** The light of the lighthouse goes round: it widens and fades as it turns to us, and comes out on the other side. */
  lighthouse: {
    sound: "waves",
    quiet: (svg) => [...sky(svg), ...find(svg, "beam").map((b) => idle(b, [{ opacity: 1 }, { opacity: 0.6 }], 2100)), ...find(svg, "sea").map((s) => heave(s))],
    tap: (svg) => [
      ...find(svg, "beam").map((b) => go(b, 4200, ["scale(1, 1)", "scale(1, 1.9)", "scale(-1, 1.9)", "scale(-1, 1)", "scale(-1, 1)", "scale(-1, 1.9)", "scale(1, 1.9)", "scale(1, 1)"], { around: at(180, 62), when: [0, 0.22, 0.2201, 0.44, 0.54, 0.77, 0.7701, 1], seen: [1, 0, 0, 1, 1, 0, 0, 1], ease: ["ease-in", "steps(1, end)", "ease-out", "linear", "ease-in", "steps(1, end)", "ease-out"] })),
      ...find(svg, "lamp").map((l) => go(l, 4200, ["scale(1)", "scale(1)", "scale(1)", "scale(1)", "scale(1)"], { seen: [1, 0.35, 1, 0.35, 1] })),
    ],
  },

  /** The brush sweeps the bones clean. */
  fossil: {
    sound: "sweep",
    quiet: (svg) => find(svg, "brush").map((b) => sway(b, 3, 2300, at(330, 140))),
    tap: (svg) => find(svg, "brush").map((b) => go(b, 3600, ["translate(0, 0) rotate(0deg)", "translate(-60px, -34px) rotate(12deg)", "translate(-96px, -78px) rotate(-14deg)", "translate(-124px, -40px) rotate(12deg)", "translate(-158px, -80px) rotate(-14deg)", "translate(-120px, -46px) rotate(8deg)", "translate(0, 0) rotate(0deg)"], { around: at(296, 180) })),
  },
};
