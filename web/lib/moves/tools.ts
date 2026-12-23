// What the moves of many pictures have in common. Every performance starts and ends with the picture
// at rest, so it can be played again.

import type { Picture } from "../present";
import type { Sound } from "../sound";
import { act, blink, drift, evenly, find, fold, idle, spokes, sway } from "../living-parts";

export type Moves = {
  /** Makes the picture ready and starts its small movements, which go on for as long as it is seen. */
  quiet: (svg: SVGSVGElement) => Animation[];
  /** What a tap does. Ends where it began, so it can be played again. */
  tap: (svg: SVGSVGElement) => Animation[];
  sound: Sound;
};
export type Theme = Partial<Record<Picture, Moves>>;

export const GLIDE = "cubic-bezier(0.45, 0, 0.4, 1)";
export const REST = "none";

/** A picture with its surroundings, not cut out for the treehouse, where a big move would leave the frame. */
export const whole = (svg: SVGSVGElement) => svg.viewBox.baseVal.width === 360 && svg.viewBox.baseVal.height === 220;

/** A point of the drawing for a part to turn around. */
export const at = (x: number, y: number) => `${x}px ${y}px`;

/** The part itself, or a group around it if it is placed with a transform, which moving it would undo. */
export const still = (el: SVGGraphicsElement) => (el.hasAttribute("transform") ? fold(el) : el);

type How = {
  around?: string;
  delay?: number;
  /** When each step is reached, from 0 to 1. Even without it. */
  when?: number[];
  /** How much of the part is seen at each step. */
  seen?: number[];
  ease?: string | string[];
};

/** One performance of a part, step by step. It moves a group around the part, so the part's own small
 * movement goes on inside. */
export function go(el: SVGGraphicsElement, ms: number, steps: string[], { around, delay = 0, when, seen, ease = "ease-in-out" }: How = {}) {
  const frames = steps.map((transform, i) => ({
    transform,
    easing: typeof ease === "string" ? ease : (ease[i] ?? "ease-in-out"),
    ...(when ? { offset: when[i] } : {}),
    ...(seen ? { opacity: seen[i] } : {}),
  }));
  return act(fold(still(el)), frames, { duration: ms, delay }, around);
}

/** Turns to each angle and back to rest. */
export const turns = (el: SVGGraphicsElement, ms: number, angles: number[], around: string, delay = 0) =>
  go(el, ms, [0, ...angles, 0].map((a) => `rotate(${a}deg)`), { around, delay });

/** A jump that starts with a small crouch and lands softly. `feet` is where it stands. */
export const hop = (el: SVGGraphicsElement, high: number, feet: string, delay = 0, ms = 760) =>
  go(
    el,
    ms,
    ["translateY(0) scale(1, 1)", "translateY(0) scale(1.04, 0.94)", `translateY(${-high}px) scale(0.985, 1.03)`, "translateY(0) scale(1.03, 0.96)", "translateY(0) scale(1, 1)"],
    { around: feet, delay, when: [0, 0.2, 0.52, 0.82, 1] },
  );

/** Lifts out of a box or a basket and settles again. */
export const toss = (el: SVGGraphicsElement, high: number, delay = 0, turn = 0, ms = 900) =>
  go(el, ms, ["translateY(0) rotate(0deg)", `translateY(${-high}px) rotate(${turn}deg)`, "translateY(0) rotate(0deg)", `translateY(${-high * 0.14}px) rotate(0deg)`, "translateY(0) rotate(0deg)"], {
    delay,
    when: [0, 0.4, 0.74, 0.87, 1],
    ease: ["cubic-bezier(0.3, 0, 0.35, 1)", "cubic-bezier(0.6, 0, 0.8, 0.6)", "ease-out", "ease-in"],
  });

/** Heartbeats: a stronger one and a weaker one each time. */
export const beat = (el: SVGGraphicsElement, ms: number, times: number, around = "50% 50%", big = 1.12) =>
  go(el, ms, ["scale(1)", ...Array.from({ length: times }, () => [`scale(${big})`, "scale(1)", `scale(${1 + (big - 1) * 0.55})`, "scale(1)", "scale(1)"]).flat()], { around });

/** Grows a little and goes back. */
export const swell = (el: SVGGraphicsElement, ms: number, size: number, around = "50% 50%", delay = 0) =>
  go(el, ms, ["scale(1)", `scale(${size})`, "scale(1)"], { around, delay });

/** Shrinks away and grows back, a little past its size and then right. */
export const regrow = (el: SVGGraphicsElement, ms: number, around: string, delay = 0, from = 0.05) =>
  go(el, ms, ["scale(1)", `scale(${from})`, `scale(${from})`, "scale(1.07)", "scale(1)"], { around, delay, when: [0, 0.22, 0.3, 0.8, 1] });

/** Turns round and round without an end. */
export const spin = (el: SVGGraphicsElement, ms: number, around: string) =>
  act(still(el), [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: ms, iterations: Infinity }, around);

/** Double doors and single ones turn on their hinges, seen from the front. */
export const door = (el: SVGGraphicsElement, ms: number, hinge: string, delay = 0) =>
  go(el, ms, ["scaleX(1)", "scaleX(0.22)", "scaleX(0.22)", "scaleX(1)"], { around: hinge, delay, when: [0, 0.32, 0.66, 1] });

export const sky = (svg: SVGSVGElement) => find(svg, "cloud").map((c, i) => drift(c, 9, 13000 + i * 2600));
export const heave = (el: SVGElement, by = 2.5, ms = 3400) => idle(el, [{ transform: "translateY(0)" }, { transform: `translateY(${by}px)` }], ms);

/** Grass, trees and leaves in a light wind. */
export const breeze = (svg: Element, part: string, degrees = 2.4, around = "50% 100%") =>
  find(svg, part).map((p, i) => sway(still(p), degrees, 2900 + i * 370, around));

/** What is in a group that was put around it to move it. */
const bare = (el: Element) => (el.classList.contains("fold") ? el.firstElementChild! : el) as SVGGraphicsElement;

/** The children of a part, for the ones drawn as a few loose shapes. */
export const pieces = (svg: Element, part: string) => find(svg, part).flatMap((p) => [...p.children].map(bare));

export const twinkle = (svg: Element) =>
  pieces(svg, "stars")
    .slice(0, 7)
    .map((s, i) => idle(s, [{ opacity: 1 }, { opacity: 0.35 }], 1500 + i * 370));

export const flurry = (svg: Element) =>
  pieces(svg, "snowflakes")
    .slice(0, 9)
    .map((f, i) => idle(f, [{ transform: "translate(-3px, -5px)" }, { transform: "translate(4px, 7px)" }], 2600 + i * 330));

/** Steam that rises and thins out, again and again. */
export const steam = (svg: Element) =>
  find(svg, "steam").map((s) =>
    act(s, [{ transform: "translateY(7px) scaleY(0.8)", opacity: 0 }, { transform: "none", opacity: 1, offset: 0.4 }, { transform: "translateY(-9px) scaleY(1.1)", opacity: 0 }], { duration: 3200, iterations: Infinity, delay: -1280 }, "50% 100%"),
  );

/** Bubbles that go up by `by` and start again. */
export const bubbling = (svg: Element, part = "bubbles", by = 22) =>
  pieces(svg, part).map((b, i) =>
    act(b, [{ transform: `translateY(${by * 0.7}px) scale(0.6)`, opacity: 0 }, { transform: "none", opacity: 1, offset: 0.4 }, { transform: `translateY(${-by}px) scale(1.1)`, opacity: 0 }], { duration: 3000 + i * 260, iterations: Infinity, delay: -1200 - i * 700 }),
  );

/** Pairs, such as ears, are drawn left, right, left, right. */
export const sides = (pair: Element): [SVGGraphicsElement[], SVGGraphicsElement[]] => {
  const all = [...pair.children].map(bare);
  return [all.filter((_, i) => i % 2 === 0), all.filter((_, i) => i % 2 === 1)];
};

/** One group around everything drawn after `el`, or nothing if it comes last. */
export function after(el: Element | undefined): SVGGraphicsElement[] {
  const next = (el?.closest(".fold") ?? el)?.nextElementSibling;
  if (!next) return [];
  if (bare(next).classList.contains("after")) return [bare(next)];
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  g.setAttribute("class", "after");
  next.before(g);
  while (g.nextElementSibling) g.append(g.nextElementSibling);
  return [g];
}

export { act, blink, evenly, find, fold, idle, sway };

const LEAVES = "cubic-bezier(0.5, 0, 0.9, 0.6)";
const COMES = "cubic-bezier(0.1, 0.45, 0.35, 1)";
const JUMP = "steps(1, end)";

/** Goes out of the picture and comes back in on the other side. A cut-out only goes a little way.
 * Wheels turn as far as they roll. */
export function travel(svg: SVGSVGElement, all: SVGGraphicsElement[], { ms = 4200, radius = 19, back = false }: { ms?: number; radius?: number; back?: boolean } = {}) {
  const far = whole(svg);
  const time = far ? ms : 1700;
  const way = back ? -1 : 1;
  const x = far ? [0, 345 * way, -345 * way, 0] : [0, -5 * way, 11 * way, 0];
  const how: How = far ? { when: [0, 0.47, 0.4701, 1], ease: [LEAVES, JUMP, COMES] } : { when: [0, 0.25, 0.65, 1] };
  const angle = (d: number) => `rotate(${((d / radius) * 57.3).toFixed(0)}deg)`;
  return [
    ...all.map((a) => go(a, time, x.map((d) => `translateX(${d}px)`), how)),
    ...find(svg, "wheel").flatMap((w) => [
      go(w, time, x.map(angle), how),
      ...[...w.querySelectorAll<SVGElement>(".spokes")].map((s) => act(s, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], { duration: time })),
    ]),
  ];
}

/** A motor running: the body trembles on its wheels, very little. */
export function motor(svg: SVGSVGElement, ...bodies: string[]) {
  spokes(svg);
  return bodies.flatMap((b) => find(svg, b)).map((b) => idle(b, [{ transform: "translateY(0)" }, { transform: "translateY(-0.9px)" }], 420));
}

/** Two lamps, one after the other. */
export const lamps = (svg: SVGSVGElement, ms = 3000) =>
  find(svg, "light").map((l, i) => act(l, Array.from({ length: 13 }, (_, n) => ({ opacity: n % 12 === 0 || n % 2 === i % 2 ? 1 : 0.4 })), { duration: ms, easing: "linear" }));
