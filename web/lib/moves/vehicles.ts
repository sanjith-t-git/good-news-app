// Things that drive, fly and sail.

import { holding } from "../living-parts";
import { at, find, flurry, go, heave, hop, idle, lamps, motor, sky, sway, travel, turns, twinkle, whole, type Theme } from "./tools";

type Part = SVGGraphicsElement;

/** A car, a van or a bus that drives away and comes back. */
const drives = (parts: (svg: SVGSVGElement) => Part, body: string, radius = 19): Pick<Theme[keyof Theme] & object, "quiet" | "tap"> => ({
  quiet: (svg) => {
    parts(svg);
    return [...motor(svg, body), ...sky(svg)];
  },
  tap: (svg) => travel(svg, [parts(svg)], { radius }),
});
const one = (name: string) => (svg: SVGSVGElement) => find(svg, name)[0];

export const VEHICLES: Theme = {
  /** The boat sails off over the waves and comes back. */
  boat: {
    sound: "waves",
    quiet: (svg) => [
      ...sky(svg),
      ...find(svg, "boat").map((b) => idle(b, [{ transform: "translateY(-1px) rotate(-1.4deg)" }, { transform: "translateY(2px) rotate(1.4deg)" }], 2100, at(182, 172))),
      ...find(svg, "flag").map((f) => idle(f, [{ transform: "scaleX(1) skewY(0deg)" }, { transform: "scaleX(0.8) skewY(7deg)" }], 620, at(186, 55))),
      ...find(svg, "waves").map((w) => heave(w, 3.5, 2600)),
    ],
    tap: (svg) =>
      find(svg, "boat").map((b) =>
        whole(svg)
          ? go(b, 4600, ["translateX(0)", "translateX(285px)", "translateX(-290px)", "translateX(0)"], { when: [0, 0.46, 0.4601, 1], ease: ["cubic-bezier(0.5, 0, 0.8, 0.7)", "steps(1, end)", "cubic-bezier(0.2, 0.35, 0.4, 1)"] })
          : turns(b, 2600, [-6, 5, -4, 3], at(182, 172)),
      ),
  },

  /** The motorbike rides off with its presents, and the teddy holds on. */
  motorbike: {
    sound: "roll",
    quiet: (svg) => {
      holding(svg, "gifts", "");
      return [...motor(svg, "frame", "gifts"), ...sky(svg), ...find(svg, "teddy").map((t) => sway(t, 4, 900, at(134, 107)))];
    },
    tap: (svg) => [...travel(svg, [holding(svg, "gifts", "")], { radius: 28 }), ...find(svg, "teddy").map((t) => turns(t, whole(svg) ? 4200 : 1700, [-13, -10, 9, -4], at(134, 107)))],
  },

  /** The sleigh glides away over the snow and comes back. */
  sleigh: {
    sound: "chime",
    quiet: (svg) => {
      holding(svg, "sack", "runners");
      return [...flurry(svg), ...find(svg, "sack").map((s) => idle(s, [{ transform: "scaleY(1)" }, { transform: "scaleY(1.02)" }], 1900, at(149, 130)))];
    },
    tap: (svg) => {
      const sleigh = holding(svg, "sack", "runners");
      return [...travel(svg, [sleigh], { ms: 4400 }), ...find(svg, "gift").map((g) => hop(g, 6, at(194, 124), whole(svg) ? 3000 : 500))];
    },
  },

  /** The wagon rolls off with its load and comes back, and the ball hops as it stops. */
  wagon: {
    sound: "roll",
    quiet: (svg) => {
      holding(svg, "gift", "wheel");
      return [...motor(svg), ...sky(svg), ...find(svg, "handle").map((h) => sway(h, 2.4, 1900, at(258, 153)))];
    },
    tap: (svg) => [...travel(svg, [holding(svg, "gift", "wheel")], { radius: 17 }), ...find(svg, "ball").map((b) => hop(b, 17, at(176, 125), whole(svg) ? 3500 : 900))],
  },

  van: { sound: "roll", ...drives((svg) => holding(svg, "van", "wheel"), "van", 18) },
  schoolbus: { sound: "toot", ...drives((svg) => holding(svg, "bus", "wheel"), "bus") },
  ambulance: { sound: "roll", ...drives(one("ambulance"), ""), tap: (svg) => [...travel(svg, find(svg, "ambulance")), ...lamps(svg, whole(svg) ? 4200 : 1700)] },
  policecar: { sound: "roll", ...drives(one("policecar"), "", 20), tap: (svg) => [...travel(svg, find(svg, "policecar"), { radius: 20 }), ...lamps(svg, whole(svg) ? 4200 : 1700)] },
  car: {
    sound: "toot",
    ...drives(one("car"), "", 20),
    tap: (svg) => [...travel(svg, find(svg, "car"), { radius: 20 }), ...find(svg, "bow").map((b) => turns(b, whole(svg) ? 4200 : 1700, [-9, -9, 7, -4], at(183, 66)))],
  },

  /** The fire engine puts its ladder up, with its light flashing, and takes it down again. */
  firetruck: {
    sound: "rise",
    quiet: (svg) => [...motor(svg, "truck"), ...sky(svg)],
    tap: (svg) => [
      // Up close in the treehouse there is little room above it, and a high ladder was cut off.
      ...find(svg, "ladder").map((l) => go(l, 3600, (whole(svg) ? [0, 33, 31, 33, 0] : [0, 9, 8, 9, 0]).map((d) => `rotate(${d}deg)`), { around: at(208, 66), when: [0, 0.36, 0.44, 0.62, 1] })),
      ...lamps(svg, 3600),
    ],
  },

  /** The bicycle rides off and comes back. */
  bicycle: {
    sound: "bell",
    quiet: (svg) => {
      holding(svg, "wheel", "");
      return [...sky(svg), ...find(svg, "basket").map((b) => sway(b, 2, 1700, at(236, 82)))];
    },
    tap: (svg) => travel(svg, [holding(svg, "wheel", "")], { radius: 39.5 }),
  },

  /** The rocket takes off and comes back down on its flame. */
  rocket: {
    sound: "whoosh",
    quiet: (svg) => {
      holding(svg, "flame", "rocket");
      return [
        ...twinkle(svg),
        ...find(svg, "flame").map((f) => idle(f, [{ transform: "scaleY(1)" }, { transform: "scaleY(0.84)" }], 190, "50% 0%")),
        ...find(svg, "smoke").map((s) => idle(s, [{ transform: "scale(1)" }, { transform: "scale(1.05)" }], 1300, "50% 100%")),
      ];
    },
    tap: (svg) => {
      const up = whole(svg) ? -250 : -16;
      const time = whole(svg) ? 4600 : 2200;
      return [
        go(holding(svg, "flame", "rocket"), time, ["translate(0, 0)", "translate(-1px, 1px)", "translate(1px, 0)", "translate(-1px, 1px)", "translate(0, 0)", `translate(0, ${up}px)`, `translate(0, ${up}px)`, "translate(0, 0)"], {
          when: [0, 0.03, 0.06, 0.09, 0.12, 0.46, 0.52, 1],
          ease: ["linear", "linear", "linear", "linear", "cubic-bezier(0.6, 0, 0.9, 0.6)", "linear", "cubic-bezier(0.15, 0.6, 0.35, 1)"],
        }),
        ...find(svg, "smoke").map((s) => go(s, time, ["scale(1)", "scale(1.2, 1.12)", "scale(1.5, 0.8)", "scale(0.9)", "scale(1.2, 1.05)", "scale(1)"], { around: at(178, 216), when: [0, 0.16, 0.4, 0.6, 0.86, 1], seen: [1, 1, 0, 0, 1, 1] })),
      ];
    },
  },

  /** The helicopter leans, flies a round and comes back to hover. */
  helicopter: {
    sound: "whirr",
    quiet: (svg) => [
      idle(holding(svg, "helicopter", "rotor"), [{ transform: "translateY(-2px)" }, { transform: "translateY(2px)" }], 1700),
      ...sky(svg),
      ...find(svg, "rotor").map((r) => idle(r, [{ transform: "scaleX(1)" }, { transform: "scaleX(0.3)" }], 170, at(164, 36))),
      ...find(svg, "rope").map((r) => sway(r, 7, 1500, at(176, 128))),
    ],
    tap: (svg) => {
      const k = whole(svg) ? 1 : 0.18;
      const path = [[0, 0, 0], [-34, 6, -7], [-62, -8, -4], [-30, -14, 5], [26, -6, 6], [0, 0, 0]].map(([x, y, a]) => `translate(${x * k}px, ${y * k}px) rotate(${a}deg)`);
      return [go(holding(svg, "helicopter", "rotor"), 4200, path, { around: at(170, 90), when: [0, 0.22, 0.42, 0.62, 0.82, 1] }), ...find(svg, "rope").map((r) => turns(r, 4200, [14, 8, -13, -10, 8], at(176, 128)))];
    },
  },

  /** The horse rocks on its rockers. */
  rockinghorse: {
    sound: "creak",
    quiet: (svg) => [...find(svg, "tail").map((t) => sway(t, 5, 1900, at(116, 114)))],
    tap: (svg) => {
      // It rolls on the curve of the rockers, whose middle is high above it.
      const angles = [0, -8, 8, -7, 6, -3.5, 0];
      return [
        go(holding(svg, "rockers", ""), 3400, angles.map((a) => `translateX(${(a * 3.09).toFixed(1)}px) rotate(${a}deg)`), { around: at(180, 195) }),
        ...find(svg, "tail").map((t) => turns(t, 3400, [12, -12, 10, -8, 4], at(116, 114), 80)),
      ];
    },
  },
};

