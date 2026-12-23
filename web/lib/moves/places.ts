// Houses, streets and places to meet.

import { puffs, scatter } from "../living-parts";
import { act, at, beat, breeze, door, find, go, hop, idle, pieces, sky, sway, toss, turns, type Theme } from "./tools";

const LIT = '[fill="#FFE9A8"]:not(.shade)';
const windows = (svg: Element, glass: string) => [...svg.querySelectorAll<SVGGraphicsElement>(`rect[fill="${glass}"]:not(.shade)`)];
/** Lights that go out and come on again, one window after the other. */
const lightUp = (all: SVGGraphicsElement[], gap: number) =>
  all.map((w, i) => go(w, 1500, ["none", "none", "none", "none"], { delay: ((i * 7) % all.length) * gap, when: [0, 0.25, 0.6, 1], seen: [1, 0.2, 0.2, 1] }));

export const PLACES: Theme = {
  /** The clinic opens its door, and its sign lights up. */
  clinic: {
    sound: "door",
    quiet: (svg) => [...breeze(svg, "tree", 1.6), ...find(svg, "sign").map((s) => idle(s, [{ transform: "scale(1)" }, { transform: "scale(1.04)" }], 1700))],
    tap: (svg) => [...find(svg, "door").map((d) => door(d, 2900, at(70, 125))), ...find(svg, "sign").map((s) => beat(s, 2600, 2, "50% 50%", 1.2))],
  },

  /** School is on: the clock goes round, the door opens and the flag flies. */
  school: {
    sound: "bell",
    quiet: (svg) => [...sky(svg), ...find(svg, "cloth").map((c) => idle(c, [{ transform: "scaleX(1) skewY(0deg)" }, { transform: "scaleX(0.82) skewY(8deg)" }], 640, at(181, 25)))],
    tap: (svg) => [
      ...find(svg, "clock").map((c) => go(c, 2900, ["rotate(0deg)", "rotate(360deg)"], { around: at(180, 92) })),
      ...find(svg, "door").map((d) => door(d, 2900, at(167, 160))),
    ],
  },

  /** The columns stretch one after the other, and the roof rides over them like a wave. */
  temple: {
    sound: "hop",
    quiet: (svg) => [...sky(svg), ...breeze(svg, "tree", 2)],
    tap: (svg) => [
      ...find(svg, "columns").map((c) => go(c, 1700, ["scaleY(1)", "scaleY(1.12)", "scaleY(1.12)", "scaleY(1.12)", "scaleY(1)"], { around: at(180, 164) })),
      ...find(svg, "column").map((c, i) => go(c, 900, ["scaleY(1)", "scaleY(1.06)", "scaleY(0.99)", "scaleY(1)"], { around: at([117, 153, 189, 225][i], 164), delay: i * 230, when: [0, 0.4, 0.75, 1] })),
      ...find(svg, "roof").map((r) => go(r, 1700, ["translateY(0) rotate(0deg)", "translateY(-6px) rotate(1.3deg)", "translateY(-6px) rotate(0deg)", "translateY(-6px) rotate(-1.3deg)", "translateY(0) rotate(0deg)"], { around: at(180, 98) })),
    ],
  },

  /** The neighbours open their doors, and the flags flutter. */
  houses: {
    sound: "door",
    quiet: (svg) => [...sky(svg), ...pieces(svg, "bunting").slice(1).map((f, i) => sway(f, 9, 1500 + i * 170, "50% 0%"))],
    tap: (svg) => [
      ...find(svg, "door").map((d, i) => door(d, 2300, [at(101, 160), at(246, 160), at(172, 164)][i], [0, 760, 380][i])),
      ...find(svg, "house").map((h, i) => go(h, 900, ["scaleY(1)", "scaleY(1.05)", "scaleY(0.99)", "scaleY(1)"], { around: "50% 100%", delay: [0, 760, 380][i] })),
      ...pieces(svg, "bunting").slice(1).map((f, i) => turns(f, 2200, [24, -20, 14, -8], "50% 0%", i * 90)),
    ],
  },

  /** The lights go on all along the street. */
  street: {
    sound: "twinkle",
    quiet: (svg) => sky(svg),
    tap: (svg) => lightUp(windows(svg, "#FFE9A8"), 80),
  },

  /** The cottage opens its door, and smoke rises from the chimney. */
  cottage: {
    sound: "door",
    quiet: (svg) => [...sky(svg), ...puffs(svg)],
    tap: (svg) => [
      ...find(svg, "door").map((d) => door(d, 2900, at(166, 160))),
      ...find(svg, "window").flatMap((w, i) => [...w.querySelectorAll<SVGGraphicsElement>(LIT)].map((l) => go(l, 1700, ["none", "none", "none"], { delay: 300 + i * 300, seen: [1, 0.35, 1] }))),
      ...pieces(svg, "flowers").map((f, i) => go(f, 1300, ["scale(1)", "scale(1.4)", "scale(1)"], { delay: 500 + Math.floor(i / 2) * 200 })),
    ],
  },

  /** The doors of the hospital slide open. */
  hospital: {
    sound: "door",
    quiet: (svg) => sky(svg),
    tap: (svg) => {
      const [right, left] = find(svg, "door");
      return [door(right, 3000, at(200, 162)), door(left, 3000, at(160, 162)), ...lightUp(pieces(svg, "windows"), 90)];
    },
  },

  /** The swing swings. */
  playground: {
    sound: "creak",
    quiet: (svg) => [...sky(svg), ...find(svg, "swing").map((s) => sway(s, 5, 1500, at(119, 84)))],
    tap: (svg) => find(svg, "swing").map((s) => turns(s, 4000, [24, -26, 22, -17, 10, -4], at(119, 84))),
  },

  /** The awning ripples, and the fruit on top jumps. */
  market: {
    sound: "hop",
    quiet: (svg) => [...sky(svg), ...pieces(svg, "awning").filter((_, i) => i % 2 === 0).map((a, i) => idle(a, [{ transform: "scaleY(1)" }, { transform: "scaleY(1.03)" }], 1500 + (i % 3) * 260, "50% 0%"))],
    tap: (svg) => [
      ...pieces(svg, "awning").map((a, i) => go(a, 1100, ["scaleY(1)", "scaleY(1.17)", "scaleY(0.94)", "scaleY(1)"], { around: "50% 0%", delay: i * 100, when: [0, 0.35, 0.7, 1] })),
      ...pieces(svg, "fruit").map((f, i) => (i % 3 === 2 ? toss(f, 22, 300 + Math.floor(i / 3) * 260, 30) : hop(f, 3, "50% 100%", 300 + Math.floor(i / 3) * 260))),
    ],
  },

  /** A breeze shakes the tree, and a few leaves come down. */
  park: {
    sound: "breeze",
    quiet: (svg) => {
      scatter(svg, "leaf", 7, "#79AD80", find(svg, "tree")[0]);
      return [...sky(svg), ...find(svg, "crown").map((c) => sway(c, 2, 2700, at(230, 110)))];
    },
    tap: (svg) => [
      ...find(svg, "crown").map((c) => turns(c, 2300, [5, -5, 4, -3], at(230, 112))),
      ...[...svg.querySelectorAll<SVGGraphicsElement>(".leaf")].map((l, i) => {
        const x = 192 + i * 13;
        const y = 78 + ((i * 17) % 30);
        const side = i % 2 ? 11 : -11;
        return act(l, [`translate(${x}px, ${y}px) rotate(0deg)`, `translate(${x + side}px, ${y + 32}px) rotate(50deg)`, `translate(${x - side}px, ${y + 66}px) rotate(-30deg)`, `translate(${x + side}px, ${192 + (i % 3) * 5}px) rotate(80deg)`].map((transform, n) => ({ transform, opacity: [0, 1, 1, 0][n], easing: "ease-in-out" })), { duration: 2700, delay: 250 + i * 130 }, at(0, 0));
      }),
      ...pieces(svg, "flowers").map((f, i) => go(f, 1300, ["scale(1)", "scale(1.35)", "scale(1)"], { delay: 900 + Math.floor(i / 2) * 180 })),
    ],
  },

  /** The family sways together, and the child jumps for joy. */
  home: {
    sound: "hum",
    quiet: (svg) => [...sky(svg), ...find(svg, "family").map((f) => idle(f, [{ transform: "scaleY(1)" }, { transform: "scaleY(1.012)" }], 1900, "50% 100%"))],
    tap: (svg) => {
      const [left, right, child] = find(svg, "person");
      return [
        turns(left, 2700, [5, -2, 5, -2], at(142, 217)),
        turns(right, 2700, [-5, 2, -5, 2], at(218, 217)),
        hop(child, 9, at(180, 219), 300, 1000),
        ...find(svg, "hands").map((h) => go(h, 1000, ["translateY(0)", "translateY(0)", "translateY(-7px)", "translateY(0)", "translateY(0)"], { delay: 300, when: [0, 0.2, 0.52, 0.82, 1] })),
        ...find(svg, "door").map((d) => door(d, 2900, at(158, 156))),
      ];
    },
  },
};
