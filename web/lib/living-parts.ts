// Small tools for moving the named parts of a picture.

const NS = "http://www.w3.org/2000/svg";

export const find = (within: Element, part: string) => [...within.querySelectorAll<SVGGraphicsElement>(`[data-part="${part}"]`)];

// Three copies of a shape, each a little wider and all of them faint, look like the soft shadow.
const SHADE = [
  { wider: 3.6, opacity: 0.07 },
  { wider: 1.6, opacity: 0.1 },
  { wider: 0, opacity: 0.16 },
];

/** The drawings have soft shadows made with a filter. Safari works each one out again for every frame,
 * which left the turtles at 3 frames a second, so a moving picture has plain shapes for shadows. */
export function lightShadows(svg: SVGSVGElement) {
  for (const shape of svg.querySelectorAll('[filter="url(#s)"]')) {
    shape.removeAttribute("filter");
    const g = document.createElementNS(NS, "g");
    shape.replaceWith(g);
    const line = shape.getAttribute("fill") === "none";
    for (const { wider, opacity } of SHADE) {
      const shade = shape.cloneNode() as SVGElement;
      if (!line) shade.setAttribute("fill", "#3A2A18");
      if (line || wider) {
        shade.setAttribute("stroke", "#3A2A18");
        shade.setAttribute("stroke-width", String(wider + (line ? Number(shape.getAttribute("stroke-width")) : 0)));
        shade.setAttribute("stroke-linejoin", "round");
      }
      shade.setAttribute("opacity", String(opacity));
      shade.setAttribute("transform", `${shape.getAttribute("transform") ?? ""} translate(0.8 2.2)`);
      shade.setAttribute("class", "shade");
      g.append(shade);
    }
    g.append(shape);
  }
}

/** A group around the part. Some parts are already placed with a transform, which moving them would
 * undo, and a tap can move the group while the part inside goes on with its small movement. */
export function fold(part: SVGGraphicsElement): SVGGraphicsElement {
  const over = part.parentElement;
  if (over?.classList.contains("fold")) return over as unknown as SVGGraphicsElement;
  const g = document.createElementNS(NS, "g");
  g.setAttribute("class", "fold");
  part.replaceWith(g);
  g.append(part);
  return g;
}

/** One group around everything from the first `from` to the last `to`, or to just before the first. */
export function holding(svg: Element, from: string, to: string, including = true): SVGGraphicsElement {
  const name = `held-${from}`;
  const made = svg.querySelector<SVGGraphicsElement>(`.${name}`);
  if (made) return made;
  const g = document.createElementNS(NS, "g");
  g.setAttribute("class", name);
  const first = find(svg, from)[0];
  const ends = find(svg, to);
  const last = including ? ends[ends.length - 1] : ends[0]?.previousElementSibling;
  first.before(g);
  for (let el: Element | null = first; el; ) {
    const next: Element | null = el.nextElementSibling;
    g.append(el);
    if (el === last) break;
    el = next;
  }
  return g;
}

export const evenly = (n: number, make: (k: number, i: number) => Keyframe): Keyframe[] => Array.from({ length: n }, (_, i) => make(i / (n - 1), i));

/** `around` is the point that stays put: in % of the part itself, or in px of the drawing. */
export function act(el: SVGElement, frames: Keyframe[], how: KeyframeAnimationOptions, around = "50% 50%") {
  el.style.transformBox = around.includes("px") ? "view-box" : "fill-box";
  el.style.transformOrigin = around;
  return el.animate(frames, how);
}

/** To and fro without an end. */
export const idle = (el: SVGElement, frames: Keyframe[], ms: number, around?: string) =>
  act(el, frames, { duration: ms, direction: "alternate", iterations: Infinity, easing: "ease-in-out" }, around);

export const sway = (el: SVGElement, degrees: number, ms: number, around: string) =>
  idle(el, [{ transform: `rotate(${-degrees / 2}deg)` }, { transform: `rotate(${degrees / 2}deg)` }], ms, around);

export const drift = (el: SVGGraphicsElement, by: number, ms: number) =>
  idle(fold(el), [{ transform: `translateX(${-by}px)` }, { transform: `translateX(${by}px)` }], ms);

/** Closes the eyes for a moment. An eye is drawn as circles, and `at` is where each eye is across. */
export function blink(face: Element, at: number[], every: number): Animation[] {
  const eyes = [...face.querySelectorAll<SVGElement>("circle:not(.shade)")].filter((c) => at.some((x) => Math.abs(Number(c.getAttribute("cx")) - x) < 2.5));
  const shut = 170 / every;
  return eyes.map((eye) =>
    act(eye, [{ transform: "scaleY(1)" }, { transform: "scaleY(1)", offset: 1 - shut }, { transform: "scaleY(0.08)", offset: 1 - shut / 2 }, { transform: "scaleY(1)" }], { duration: every, iterations: Infinity }),
  );
}

/** Smoke that rises, thins out and starts again. */
export const puffs = (svg: SVGSVGElement) =>
  find(svg, "smoke").flatMap((s) => {
    const all = [...s.children] as SVGElement[];
    return all.map((p, i) =>
      act(
        p,
        [{ transform: "translate(6px, 12px) scale(0.6)", opacity: 0 }, { transform: "none", opacity: 1, offset: 0.35 }, { transform: "translate(-9px, -16px) scale(1.2)", opacity: 0 }],
        { duration: 3000, iterations: Infinity, delay: -(3000 / all.length) * i },
      ),
    );
  });

/** Wheels are round, so nobody would see them turn without these. */
export function spokes(svg: SVGSVGElement) {
  for (const wheel of find(svg, "wheel")) {
    if (wheel.querySelector(".spokes")) continue;
    const c = wheel.querySelectorAll("circle:not(.shade)")[1];
    const [x, y, r] = ["cx", "cy", "r"].map((a) => Number(c.getAttribute(a)));
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", `M${x - r} ${y}h${2 * r}M${x} ${y - r}v${2 * r}`);
    path.setAttribute("stroke", "#33303A");
    path.setAttribute("stroke-width", "2");
    path.setAttribute("class", "spokes");
    path.setAttribute("opacity", "0");
    c.after(path);
  }
}

/** Flakes for a shaken globe, kept inside its glass. They wait unseen. */
export function snow(svg: SVGSVGElement) {
  if (svg.querySelector(".snow")) return;
  const glass = find(svg, "globe")[0].querySelector("circle:not(.shade)")!;
  const [x, y, r] = ["cx", "cy", "r"].map((a) => Number(glass.getAttribute(a)));
  const id = `${svg.id}-glass`;
  const clip = document.createElementNS(NS, "clipPath");
  clip.id = id;
  const round = document.createElementNS(NS, "circle");
  for (const [k, v] of Object.entries({ cx: x, cy: y, r: r - 2 })) round.setAttribute(k, String(v));
  clip.append(round);
  svg.querySelector("defs")!.append(clip);
  const g = document.createElementNS(NS, "g");
  g.setAttribute("class", "snow");
  g.setAttribute("clip-path", `url(#${id})`);
  for (let i = 0; i < 30; i++) {
    const flake = document.createElementNS(NS, "circle");
    const across = ((i * 37) % 100) / 50 - 1;
    const down = ((i * 61) % 100) / 100;
    for (const [k, v] of Object.entries({ cx: x + across * r * 0.85, cy: y - r * 0.45 + down * r * 0.7, r: 1.8 + (i % 3) * 0.7, opacity: 0 })) flake.setAttribute(k, String(v));
    flake.setAttribute("fill", i % 3 ? "#8FBAC6" : "#FFFFFF");
    g.append(flake);
  }
  find(svg, "flakes")[0].after(g);
}

/** Small leaves that wait unseen in front of `by` until a move carries them. */
export function scatter(svg: SVGSVGElement, name: string, count: number, color: string, by: Element) {
  if (svg.querySelector(`.${name}`)) return;
  for (let i = 0; i < count; i++) {
    const leaf = document.createElementNS(NS, "path");
    for (const [k, v] of Object.entries({ d: "M0 -6 Q5 0 0 6 Q-5 0 0 -6 Z", fill: color, opacity: 0, class: name })) leaf.setAttribute(k, String(v));
    by.after(leaf);
  }
}
