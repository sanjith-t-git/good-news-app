// Living pictures: a paper-cut picture whose parts move a little by themselves, and do one thing when
// they are tapped. The first five pictures are here, and the others in moves/, by theme.

import { act, blink, evenly, find, fold, holding, idle, puffs, snow, spokes, sway } from "./living-parts";
import { ANIMALS } from "./moves/animals";
import { EVERYDAY } from "./moves/everyday";
import { FRIENDS } from "./moves/friends";
import { NATURE } from "./moves/nature";
import { PLACES } from "./moves/places";
import { TABLE } from "./moves/table";
import { THINGS } from "./moves/things";
import { GLIDE, sky, whole, type Moves, type Theme } from "./moves/tools";
import { VEHICLES } from "./moves/vehicles";
import type { Picture } from "./present";

export type { Moves };

const FIRST: Theme = {
  /** The turtles walk down to the sea and swim off, and come back out of the sand. */
  turtle: {
    sound: "waves",
    quiet: (svg) => [
      ...find(svg, "turtle").flatMap((t, i) => [
        ...find(t, "head").map((h) => sway(h, 5, 2600 + i * 420, "50% 100%")),
        ...blink(t, [74, 86], 4200 + i * 1300),
      ]),
      ...find(svg, "sea").map((s) => idle(s, [{ transform: "translateY(0)" }, { transform: "translateY(2.5px)" }], 3400)),
    ],
    tap: (svg) => {
      const beach = find(svg, "sea").length > 0;
      const turtles = find(svg, "turtle");
      return turtles.flatMap((turtle, i) => {
        // The big one leads. They go up the picture, the way they face.
        const [x, y] = beach ? [[5, -58], [-8, -58], [12, -60]][i] : [0, -9];
        const steps = beach ? 9 : 4;
        const time = beach ? 5600 : 1500;
        const arrived = beach ? 0.56 : 1; // the rest of the time goes to diving, and coming back
        const walk = evenly(steps * 2 + 1, (k, n) => {
          const far = beach ? k * k * (3 - 2 * k) : Math.sin(Math.PI * k);
          const lean = n % 2 ? (n % 4 === 1 ? 5 : -5) : 0;
          return { transform: `translate(${(x * far).toFixed(1)}px, ${(y * far).toFixed(1)}px) rotate(${lean}deg)`, offset: k * arrived };
        });
        const paddle = evenly(steps * 2 + 1, (k, n) => ({ transform: `rotate(${n % 2 ? (n % 4 === 1 ? 9 : -9) : 0}deg)`, offset: k * arrived }));
        const how = { duration: time, delay: i * 260 };
        if (beach) {
          const away = { transform: `translate(${x}px, ${y - 12}px) scale(0.72)` };
          walk.push({ ...away, offset: 0.7, easing: "steps(1, end)" }, { transform: "none", offset: 0.71 }, { transform: "none" });
          paddle.push({ transform: "none" });
        }
        const moves = [act(fold(turtle), walk, how), ...find(turtle, "flippers").map((f) => act(f, paddle, how))];
        const dive = [{ opacity: 1 }, { opacity: 1, offset: arrived - 0.03 }, { opacity: 0, offset: 0.68 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }];
        return beach ? [...moves, act(turtle, dive, how)] : moves;
      });
    },
  },

  /** The bee flies a loop. */
  bee: {
    sound: "buzz",
    quiet: (svg) => [
      ...sky(svg),
      ...find(svg, "flower").map((f, i) => sway(f, 2.4, 2900 + i * 370, "50% 100%")),
      ...find(svg, "bee").map((b) => idle(b, [{ transform: "translateY(-4px)" }, { transform: "translateY(4px)" }], 1500)),
      ...find(svg, "wings").map((w) => idle(w, [{ transform: "scaleY(1)" }, { transform: "scaleY(0.84)" }], 130, "50% 100%")),
    ],
    tap: (svg) => {
      const meadow = find(svg, "flower").length > 0;
      const wide = meadow ? 74 : 9;
      const high = meadow ? 44 : 7;
      const loop = evenly(25, (k) => {
        const a = 2 * Math.PI * k;
        const lean = 13 * Math.sin(a);
        return { transform: `translate(${(-wide * Math.sin(a)).toFixed(1)}px, ${(-high * (1 - Math.cos(a)) * 0.62).toFixed(1)}px) rotate(${lean.toFixed(1)}deg)` };
      });
      return [
        ...find(svg, "bee").map((b) => act(fold(b), loop, { duration: 2300, easing: GLIDE })),
        ...find(svg, "trail").map((t) => act(t, [{ opacity: 1 }, { opacity: 0, offset: 0.12 }, { opacity: 0, offset: 0.86 }, { opacity: 1 }], { duration: 2300 })),
      ];
    },
  },

  /** The train leaves on the left and comes back in on the right. */
  train: {
    sound: "chuff",
    quiet: (svg) => {
      const cars = holding(svg, "wagon", "wheel");
      spokes(svg);
      return [...puffs(svg), idle(cars, [{ transform: "translateY(0)" }, { transform: "translateY(-1.2px)" }], 420)];
    },
    tap: (svg) => {
      const cars = fold(holding(svg, "wagon", "wheel"));
      const travels = find(svg, "track").length > 0 && svg.viewBox.baseVal.width > 330;
      const time = travels ? 4200 : 1500;
      const ride = travels
        ? [
            { transform: "translateX(0)", easing: "cubic-bezier(0.55, 0, 0.9, 0.6)" },
            { transform: "translateX(-300px)", offset: 0.48, easing: "steps(1, end)" },
            { transform: "translateX(310px)", offset: 0.4801, easing: "cubic-bezier(0.1, 0.45, 0.35, 1)" },
            { transform: "translateX(0)" },
          ]
        : [{ transform: "translateX(0)" }, { transform: "translateX(-9px)", offset: 0.4 }, { transform: "translateX(0)" }];
      return [
        act(cars, ride, { duration: time, easing: travels ? "linear" : "ease-in-out" }),
        ...find(svg, "wheel").flatMap((w) => [
          act(w, [{ transform: "rotate(0)" }, { transform: `rotate(${travels ? -1440 : -180}deg)` }], { duration: time, easing: "ease-in-out" }),
          ...[...w.querySelectorAll<SVGElement>(".spokes")].map((s) => act(s, [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], { duration: time })),
        ]),
      ];
    },
  },

  /** The globe is shaken, and it snows. */
  snowglobe: {
    sound: "shake",
    quiet: (svg) => {
      snow(svg);
      const flakes = find(svg, "flakes").flatMap((f) => [...f.children] as SVGElement[]);
      return flakes.map((f, i) => idle(f, [{ transform: "translate(-2px, -3px)" }, { transform: "translate(3px, 5px)" }], 2300 + i * 310));
    },
    tap: (svg) => {
      const globe = fold(holding(svg, "globe", "base"));
      const shake = [0, -7, 6, -6, 5, -3, 1.5, 0].map((a) => ({ transform: `rotate(${a}deg)` }));
      const falling = [...svg.querySelectorAll<SVGElement>(".snow > *")];
      return [
        act(globe, shake, { duration: 820, easing: "ease-in-out" }, "50% 100%"),
        ...falling.map((f, i) => {
          const side = Math.sin(i * 12.9) * 26;
          return act(
            f,
            [
              { transform: "translate(0, 62px)", opacity: 0 },
              { transform: `translate(${side.toFixed(1)}px, -18px)`, opacity: 1, offset: 0.2, easing: "ease-in-out" },
              { transform: `translate(${(-side * 0.4).toFixed(1)}px, 34px)`, opacity: 1, offset: 0.72, easing: "ease-in" },
              { transform: `translate(${(side * 0.2).toFixed(1)}px, 66px)`, opacity: 0 },
            ],
            { duration: 3600 + (i % 7) * 260, delay: 120 + (i % 5) * 60 },
          );
        }),
      ];
    },
  },

  /** The cat tilts its head and bats the ball of yarn. */
  cat: {
    sound: "mew",
    quiet: (svg) => [
      ...find(svg, "tail").map((t) => sway(t, 7, 2100, "0% 100%")),
      ...blink(holding(svg, "ears", "collar", false), [160, 200], 4700),
    ],
    tap: (svg) => {
      const face = fold(holding(svg, "ears", "collar", false));
      const roll = { duration: 1900, delay: 260, easing: GLIDE };
      return [
        act(face, [{ transform: "rotate(0)" }, { transform: "rotate(-9deg)", offset: 0.22 }, { transform: "rotate(-9deg)", offset: 0.55 }, { transform: "rotate(5deg)", offset: 0.75 }, { transform: "rotate(0)" }], { duration: 1900, easing: "ease-in-out" }, "50% 92%"),
        ...find(svg, "tail").map((t) => act(fold(t), [0, 12, -8, 12, -8, 0].map((a) => ({ transform: `rotate(${a}deg)` })), { duration: 1900, easing: "ease-in-out" }, "0% 100%")),
        ...find(svg, "yarn").map((y) => act(y, [0, -40, -40, 0].map((x, i) => ({ transform: `translateX(${x}px)`, offset: [0, 0.45, 0.55, 1][i] })), roll)),
        ...find(svg, "ball").map((b) => act(b, [0, -115, -115, 0].map((a, i) => ({ transform: `rotate(${a}deg)`, offset: [0, 0.45, 0.55, 1][i] })), roll)),
      ];
    },
  },
};

const ALL: Theme = { ...FIRST, ...ANIMALS, ...FRIENDS, ...EVERYDAY, ...VEHICLES, ...NATURE, ...TABLE, ...PLACES, ...THINGS };

/** A cut-out has almost no room around it, so what moves may reach past its edge. */
const roomy = (moves: Moves): Moves => ({
  ...moves,
  quiet: (svg) => {
    if (!whole(svg)) svg.style.overflow = "visible";
    return moves.quiet(svg);
  },
});

export const MOVES = Object.fromEntries(Object.entries(ALL).map(([name, moves]) => [name, roomy(moves)])) as Theme;

export const isLiving = (picture: Picture) => !!MOVES[picture];
