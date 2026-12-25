// Things people make, carry and give.

import { holding } from "../living-parts";
import { act, after, at, beat, blink, bubbling, find, go, hop, idle, pieces, sides, still, sway, swell, toss, turns, twinkle, whole, type Theme } from "./tools";

const teddyHead = (bear: Element) => holding(bear, "ears", "nose");
const teddyQuiet = (bear: Element, every: number) => [...blink(teddyHead(bear), [162.7, 198.7], every), sway(teddyHead(bear), 1.6, 2300 + every / 9, at(180, 124))];
const teddyWave = (bear: Element, delay = 0) => {
  const [left, right] = find(bear, "arm");
  return [
    turns(teddyHead(bear), 2300, [7, 7, 4, 7], at(180, 124), delay),
    turns(right, 2300, [-86, -108, -82, -108, -86], at(214, 130), delay),
    turns(left, 2300, [8, 8, 4], at(146, 130), delay),
  ];
};

export const THINGS: Theme = {
  /** The heart on the box beats, and the pads move on their cables. */
  defibrillator: {
    sound: "thump",
    quiet: (svg) => [
      ...find(svg, "heart").map((h) => idle(h, [{ transform: "scale(1)" }, { transform: "scale(1.04)" }], 900)),
      ...find(svg, "line").map((l) => idle(l, [{ opacity: 1 }, { opacity: 0.55 }], 900)),
    ],
    tap: (svg) => [
      ...find(svg, "heart").map((h) => beat(h, 2400, 3)),
      ...find(svg, "pad").map((p, i) => turns(p, 2400, i ? [-6, 4, -6, 4] : [6, -4, 6, -4], i ? at(272, 110) : at(88, 110))),
    ],
  },

  /** The paper angels swing on the tree, and the star turns. */
  angeltree: {
    sound: "twinkle",
    quiet: (svg) => [
      ...find(svg, "tag").map((t, i) => sway(t, 7, 1900 + i * 210, "50% 0%")),
      ...find(svg, "star").map((s) => idle(s, [{ transform: "scale(1)" }, { transform: "scale(1.07)" }], 1500)),
    ],
    tap: (svg) => [
      ...find(svg, "tag").map((t, i) => turns(t, 1900, [18, -15, 12, -8, 4], "50% 0%", i * 90)),
      ...find(svg, "star").map((s) => turns(s, 1700, [-14, 14, -8], "50% 55%")),
      ...find(svg, "gift").map((g, i) => hop(g, 8, "50% 100%", 300 + i * 260)),
    ],
  },

  /** The tower of blocks wobbles and holds. */
  blocks: {
    sound: "pat",
    quiet: (svg) => [
      ...find(svg, "ball").map((b) => sway(b, 12, 2300, "50% 50%")),
      ...find(svg, "car").map((c) => idle(c, [{ transform: "translateX(-2px)" }, { transform: "translateX(3px)" }], 2700)),
    ],
    tap: (svg) => [
      ...find(svg, "block").map((b, i) => (i < 3 ? hop(b, 0, "50% 100%", i * 70) : toss(b, i < 5 ? 5 : 13, i < 5 ? 180 : 230, i % 2 ? 3 : -4))),
      ...find(svg, "roof").map((r) => toss(r, 14, 270, 9)),
      ...find(svg, "ball").map((b) => hop(b, 18, "50% 100%", 420)),
    ],
  },

  /** A page of the open book turns, and another. */
  books: {
    sound: "page",
    quiet: (svg) => [
      ...find(svg, "openbook").map((b) => idle(b, [{ transform: "translateY(-2.5px)" }, { transform: "translateY(2.5px)" }], 2300)),
      ...find(svg, "sparkle").map((s, i) => idle(s, [{ transform: "scale(1)" }, { transform: "scale(0.7)" }], 1300 + i * 400)),
    ],
    tap: (svg) => [
      ...find(svg, "page").map((p) =>
        act(
          p,
          [
            { transform: "scaleX(1) skewY(0deg)", opacity: 0, easing: "ease-in" },
            { transform: "scaleX(0.9) skewY(-3deg)", opacity: 1, offset: 0.06, easing: "ease-in" },
            { transform: "scaleX(0) skewY(-12deg)", opacity: 1, offset: 0.24, easing: "ease-out" },
            { transform: "scaleX(-1) skewY(0deg)", opacity: 1, offset: 0.42, easing: "ease-out" },
            { transform: "scaleX(-1) skewY(0deg)", opacity: 0, offset: 0.5, easing: "steps(1, end)" },
            { transform: "scaleX(1) skewY(0deg)", opacity: 0, offset: 0.51, easing: "ease-in" },
            { transform: "scaleX(0.9) skewY(-3deg)", opacity: 1, offset: 0.57, easing: "ease-in" },
            { transform: "scaleX(0) skewY(-12deg)", opacity: 1, offset: 0.74, easing: "ease-out" },
            { transform: "scaleX(-1) skewY(0deg)", opacity: 1, offset: 0.91, easing: "ease-out" },
            { transform: "scaleX(-1) skewY(0deg)", opacity: 0 },
          ],
          { duration: 2700 },
          at(180, 86),
        ),
      ),
      ...find(svg, "openbook").map((b) => go(b, 2700, ["translateY(0)", "translateY(-6px)", "translateY(-6px)", "translateY(0)"])),
      ...find(svg, "apple").map((a) => turns(a, 1500, [10, -7, 3], at(286, 187), 700)),
    ],
  },

  /** The bulb goes out and comes on again, and its rays shoot out. */
  bulb: {
    sound: "twinkle",
    quiet: (svg) => [...twinkle(svg), ...find(svg, "rays").map((r) => idle(r, [{ transform: "scale(0.98)" }, { transform: "scale(1.03)" }], 1500, at(180, 92)))],
    tap: (svg) => [
      ...find(svg, "glass").map((g) => go(g, 2600, ["none", "none", "none", "none", "none"], { when: [0, 0.14, 0.4, 0.52, 1], seen: [1, 0.38, 0.38, 1, 1] })),
      ...find(svg, "rays").map((r) => go(r, 2600, ["scale(1)", "scale(0.72)", "scale(0.72)", "scale(1.14)", "scale(1)"], { around: at(180, 92), when: [0, 0.14, 0.4, 0.66, 1], seen: [1, 0, 0, 1, 1] })),
      ...find(svg, "bulb").map((b) => go(b, 2600, ["scale(1)", "scale(1)", "scale(1.05)", "scale(1)"], { around: at(180, 170), when: [0, 0.42, 0.62, 1] })),
    ],
  },

  /** The guitar is strummed, and notes float up. */
  guitar: {
    sound: "strum",
    quiet: (svg) => find(svg, "note").map((n, i) => idle(n, [{ transform: "translateY(-3px) rotate(-3deg)" }, { transform: "translateY(3px) rotate(3deg)" }], 1700 + i * 260)),
    tap: (svg) => [
      ...find(svg, "guitar").map((g) => turns(g, 2500, [-6, 5, -4, 3], at(170, 160))),
      ...find(svg, "strings").map((s) => go(s, 2200, Array.from({ length: 25 }, (_, i) => `translateX(${i === 0 || i === 24 ? 0 : ((i % 2 ? 1.7 : -1.7) * (1 - i / 25)).toFixed(2)}px)`), { ease: "linear" })),
      ...find(svg, "note").map((n, i) => go(n, 2300, ["translate(0, 0) scale(1)", `translate(${i < 2 ? -7 : 7}px, -24px) scale(1.2)`, "translate(0, 0) scale(1)"], { delay: i * 170 })),
    ],
  },

  /** The letter comes out of its envelope and slides back in. */
  letter: {
    sound: "page",
    quiet: (svg) => pieces(svg, "hearts").map((h, i) => idle(still(h), [{ transform: "translateY(-3px)" }, { transform: "translateY(3px)" }], 1700 + i * 290)),
    tap: (svg) => [
      ...find(svg, "letter").map((l) => go(l, 2900, ["translateY(0) rotate(0deg)", "translateY(5px) rotate(0deg)", "translateY(-30px) rotate(-2.5deg)", "translateY(-28px) rotate(1.5deg)", "translateY(0) rotate(0deg)"], { around: at(180, 130), when: [0, 0.12, 0.42, 0.66, 1] })),
      ...pieces(svg, "hearts").map((h, i) => swell(h, 1100, 1.4, "50% 50%", 500 + i * 220)),
    ],
  },

  /** The rosette turns and its ribbons fly. */
  ribbon: {
    sound: "chime",
    quiet: (svg) => pieces(svg, "tails").map((t, i) => sway(t, 3, 2100 + i * 300, at(i ? 192 : 168, 122))),
    tap: (svg) => [
      // The petals have two colours in turn, so two petals further looks the same as before.
      ...find(svg, "petals").map((p) => go(p, 2500, ["rotate(0deg)", "rotate(190deg)", "rotate(180deg)"], { around: at(180, 88), when: [0, 0.8, 1] })),
      ...find(svg, "rosette").map((r) => swell(r, 2500, 1.06, at(180, 88))),
      ...pieces(svg, "tails").map((t, i) => turns(t, 2500, i ? [-11, 6, -8, 3] : [11, -6, 8, -3], at(i ? 192 : 168, 122))),
    ],
  },

  /** The helmet is lifted, as if to say hello. */
  helmet: {
    sound: "pat",
    quiet: (svg) => [idle(holding(svg, "helmet", "badge"), [{ transform: "scaleY(1)" }, { transform: "scaleY(1.01)" }], 1900, at(180, 168)), ...find(svg, "badge").map((b) => idle(b, [{ transform: "scale(1)" }, { transform: "scale(1.03)" }], 1500))],
    tap: (svg) => {
      const high = whole(svg) ? 24 : 15;
      return [go(holding(svg, "helmet", "badge"), 2300, ["translateY(0) rotate(0deg)", "translateY(2px) rotate(0deg)", `translateY(${-high}px) rotate(-15deg)`, `translateY(${-high}px) rotate(-11deg)`, "translateY(0) rotate(0deg)", "translateY(-2px) rotate(0deg)", "translateY(0) rotate(0deg)"], { around: at(150, 150), when: [0, 0.1, 0.4, 0.55, 0.84, 0.92, 1] })];
    },
  },

  /** The lifebuoy turns once on the water. */
  lifebuoy: {
    sound: "waves",
    quiet: (svg) => [idle(holding(svg, "rope", "ring"), [{ transform: "translateY(-3px) rotate(-1.5deg)" }, { transform: "translateY(3px) rotate(1.5deg)" }], 2300)],
    tap: (svg) => [
      go(holding(svg, "rope", "ring"), 3600, ["translateY(0) scale(1)", "translateY(-7px) scale(1.05)", "translateY(5px) scale(0.96)", "translateY(0) scale(1)"]),
      ...find(svg, "ring").map((r) => go(r, 3600, ["rotate(0deg)", "rotate(360deg)"], { around: at(180, 106), ease: "cubic-bezier(0.4, 0, 0.3, 1)" })),
      ...find(svg, "rope").map((r) => turns(r, 3600, [7, -5, 3], at(180, 106))),
    ],
  },

  /** The stethoscope listens, and the heart beats. */
  stethoscope: {
    sound: "thump",
    quiet: (svg) => after(find(svg, "chestpiece")[0]).map((h) => idle(h, [{ transform: "scale(1)" }, { transform: "scale(1.03)" }], 1100, at(98, 150))),
    tap: (svg) => [
      ...after(find(svg, "chestpiece")[0]).map((h) => beat(h, 2600, 3, at(98, 150), 1.15)),
      ...find(svg, "chestpiece").map((c) => beat(c, 2600, 3, at(250, 126), 1.1)),
      ...pieces(svg, "earpieces").map((p) => swell(p, 1300, 1.1)),
    ],
  },

  /** The plaster is patted on, and the hearts around it beat. */
  bandage: {
    sound: "pat",
    quiet: (svg) => after(find(svg, "bandage")[0]).flatMap((a) => [...a.children] as SVGGraphicsElement[]).map((h, i) => idle(still(h), [{ transform: "translateY(-2px)" }, { transform: "translateY(2.5px)" }], 1700 + i * 260)),
    tap: (svg) => [
      ...find(svg, "bandage").map((b) => go(b, 2100, ["scale(1) rotate(0deg)", "scale(1.12) rotate(7deg)", "scale(0.96) rotate(0deg)", "scale(1.04) rotate(0deg)", "scale(0.98) rotate(0deg)", "scale(1) rotate(0deg)"], { around: at(180, 110), when: [0, 0.32, 0.52, 0.68, 0.84, 1] })),
      ...after(find(svg, "bandage")[0]).map((h) => swell(h, 1500, 1.06, at(180, 110), 800)),
    ],
  },

  /** The toothbrush comes over and brushes the tooth. */
  tooth: {
    sound: "scrub",
    quiet: (svg) => {
      const tooth = holding(svg, "tooth", "toothbrush", false);
      after(find(svg, "toothbrush")[0]);
      return [...blink(tooth, [162.7, 198.7], 4700), sway(tooth, 1.4, 2300, at(180, 190))];
    },
    tap: (svg) => {
      // It turns round on the way, so the bristles face the tooth.
      const scrub = [0, 26, -4, 26, -4, 22].map((y) => `translate(-30px, ${y}px) scaleX(-1)`);
      return [
        ...find(svg, "toothbrush").map((b) => go(b, 3400, ["translate(0, 0) scaleX(1)", ...scrub, "translate(0, 0) scaleX(1)"], { around: at(271, 120), when: [0, 0.2, 0.32, 0.43, 0.54, 0.65, 0.76, 1] })),
        turns(holding(svg, "tooth", "toothbrush", false), 3400, [0, -2.5, 1.5, -2.5, 1.5, -2, 0], at(180, 190)),
        ...after(find(svg, "toothbrush")[0]).map((s) => go(s, 1500, ["none", "none", "none"], { delay: 1900, seen: [1, 0.2, 1] })),
      ];
    },
  },

  /** The microscope is focused: the tube goes up and down over the slide. */
  microscope: {
    sound: "ticks",
    quiet: (svg) => find(svg, "slide").map((s) => idle(s, [{ opacity: 1 }, { opacity: 0.7 }], 1500)),
    tap: (svg) => [
      ...find(svg, "tube").map((t) => go(t, 2700, [0, -13, -3, -9, 0].map((d) => `translate(${(d * 0.31).toFixed(1)}px, ${(d * 0.95).toFixed(1)}px)`))),
      ...find(svg, "slide").map((s) => go(s, 2700, ["translateX(0)", "translateX(12px)", "translateX(-9px)", "translateX(0)"])),
    ],
  },

  /** The lid lifts and the pills hop. */
  medicine: {
    sound: "hop",
    quiet: (svg) => find(svg, "pill").map((p, i) => sway(p, 3, 1900 + i * 300, "50% 100%")),
    tap: (svg) => [...find(svg, "lid").map((l) => toss(l, 16, 0, 9, 1500)), ...find(svg, "pill").map((p, i) => toss(p, [13, 24, 20][i], 350 + i * 200, [8, 0, 180][i]))],
  },

  /** The backpack jumps, and the pencil peeps out. */
  backpack: {
    sound: "hop",
    quiet: (svg) => [idle(holding(svg, "straps", "pencil"), [{ transform: "scaleY(1)" }, { transform: "scaleY(1.012)" }], 1900, at(180, 190))],
    tap: (svg) => [
      hop(holding(svg, "straps", "pencil"), 13, at(180, 190), 0, 900),
      ...find(svg, "straps").map((s) => go(s, 1300, ["scaleY(1)", "scaleY(0.85)", "scaleY(1.2)", "scaleY(1)"], { around: at(180, 62) })),
      ...find(svg, "pencil").map((p) => toss(p, 21, 520, -7, 1200)),
    ],
  },

  /** The pencils jump in their pot, one after the other. */
  pencils: {
    sound: "hop",
    quiet: (svg) => find(svg, "pencil").map((p, i) => sway(still(p), 1.8, 1900 + i * 300, "50% 100%")),
    tap: (svg) => [...find(svg, "pencil").map((p, i) => toss(p, 32, i * 190, [-4, -2, 2, 4][i])), ...find(svg, "apple").map((a) => turns(a, 1500, [12, -8, 4], at(270, 191), 800))],
  },

  /** The coat swings on its hanger and opens its arms. */
  coat: {
    sound: "sweep",
    quiet: (svg) => [sway(holding(svg, "hanger", "buttons"), 2, 2700, at(188, 16))],
    tap: (svg) => [
      turns(holding(svg, "hanger", "buttons"), 3000, [-5, 4, -3, 1.5], at(188, 16)),
      ...find(svg, "sleeves").flatMap((s) => {
        const [left, right] = sides(s);
        return [...left.map((l) => turns(l, 2600, [34, 26, 34], at(142, 72))), ...right.map((r) => turns(r, 2600, [-34, -26, -34], at(218, 72)))];
      }),
    ],
  },

  /** The balloons rise with their present and come down gently. */
  balloons: {
    sound: "rise",
    quiet: (svg) => {
      holding(svg, "balloon", "weight");
      return [...find(svg, "cloud").map((c) => idle(still(c), [{ transform: "translateX(-9px)" }, { transform: "translateX(9px)" }], 13000)), ...find(svg, "balloon").map((b, i) => sway(b, 4, 2100 + i * 270, at(180, 172)))];
    },
    tap: (svg) => {
      const up = whole(svg) ? 1 : 0.22;
      const path = [[0, 0, 0], [6, -44, 2], [-7, -68, -3], [-5, -63, 2], [5, -36, -2], [0, 0, 0]].map(([x, y, a]) => `translate(${x * up}px, ${y * up}px) rotate(${a}deg)`);
      return [go(holding(svg, "balloon", "weight"), 4000, path, { around: at(180, 110), when: [0, 0.26, 0.48, 0.58, 0.82, 1] })];
    },
  },

  /** The toys pop up out of their box. */
  toybox: {
    sound: "hop",
    quiet: (svg) => [...find(svg, "kite").map((k) => sway(k, 4, 2100, at(232, 118))), ...find(svg, "robot").map((r) => sway(r, 2, 2700, at(184, 130)))],
    tap: (svg) => [
      ...find(svg, "ball").map((b) => toss(b, 38, 0, 50, 1000)),
      ...find(svg, "robot").map((r) => toss(r, 21, 380, -5, 1000)),
      ...find(svg, "kite").map((k) => turns(k, 1700, [14, -11, 6], at(232, 116), 700)),
      ...find(svg, "block").map((b, i) => hop(b, 13, "50% 100%", 500 + i * 380)),
    ],
  },

  /** The coin drops into the pig, which hops for joy. */
  piggybank: {
    sound: "coin",
    quiet: (svg) => {
      const pig = holding(svg, "legs", "coin", false);
      after(find(svg, "coin")[0]);
      return [...blink(pig, [230.7], 4500), ...find(svg, "tail").map((t) => sway(t, 9, 1300, at(106, 120))), ...find(svg, "coin").map((c) => idle(c, [{ transform: "translateY(-2px)" }, { transform: "translateY(2px)" }], 1500))];
    },
    tap: (svg) => [
      ...find(svg, "coin").map((c) => go(c, 3000, ["translateY(0) scaleY(1)", "translateY(-7px) scaleY(1)", "translateY(16px) scaleY(1)", "translateY(16px) scaleY(0)", "translateY(-24px) scaleY(1)", "translateY(0) scaleY(1)"], { around: at(179, 67), when: [0, 0.1, 0.24, 0.32, 0.72, 1], seen: [1, 1, 1, 1, 0, 1], ease: ["ease-out", "ease-in", "linear", "steps(1, end)", "ease-out"] })),
      ...[holding(svg, "legs", "coin", false), ...after(find(svg, "coin")[0])].map((p) => hop(p, 9, at(180, 188), 960)),
      ...find(svg, "ear").map((e) => turns(e, 900, [-12, 8], at(224, 92), 1000)),
    ],
  },

  /** The jar opens, and the coin drops in. */
  jar: {
    sound: "coin",
    quiet: (svg) => find(svg, "coin").map((c) => idle(c, [{ transform: "translateY(-2px)" }, { transform: "translateY(2px)" }], 1500)),
    tap: (svg) => [
      ...find(svg, "lid").map((l) => go(l, 3000, ["translate(0, 0) rotate(0deg)", "translate(62px, -17px) rotate(24deg)", "translate(62px, -17px) rotate(24deg)", "translate(0, 0) rotate(0deg)"], { when: [0, 0.26, 0.68, 1] })),
      ...find(svg, "coin").map((c) => go(c, 3000, ["translateY(0)", "translateY(-5px)", "translateY(104px)", "translateY(104px)", "translateY(-20px)", "translateY(0)"], { when: [0, 0.2, 0.42, 0.5, 0.8, 1], seen: [1, 1, 1, 0, 0, 1], ease: ["ease-out", "cubic-bezier(0.5, 0, 0.8, 0.6)", "linear", "steps(1, end)", "ease-out"] })),
      ...pieces(svg, "coins").map((c, i) => hop(c, i > 6 ? 6 : 2.5, "50% 100%", 1150 + (i % 3) * 50, 520)),
    ],
  },

  /** The flask bubbles, and what is in the tubes swings a little. */
  flasks: {
    sound: "bubbles",
    quiet: (svg) => [...bubbling(svg, "bubbles", 12), ...pieces(svg, "fizz").map((b, i) => idle(b, [{ transform: "translateY(3px)" }, { transform: "translateY(-3px)" }], 1300 + i * 300))],
    tap: (svg) => [
      ...find(svg, "flask").map((f) => turns(f, 2600, [-5, 5, -4, 3], at(180, 188))),
      ...find(svg, "bubbles").map((b) => go(b, 2600, ["translateY(0) scale(1)", "translateY(-6px) scale(1.5)", "translateY(0) scale(1)"], { around: at(180, 44) })),
      ...pieces(svg, "fizz").map((b, i) => go(b, 1500, ["translateY(0) scale(1)", "translateY(-17px) scale(1.25)", "translateY(9px) scale(0.6)", "translateY(0) scale(1)"], { delay: i * 260, when: [0, 0.5, 0.51, 1], seen: [1, 0, 0, 1] })),
      ...find(svg, "tube").map((t, i) => hop(t, 7, "50% 100%", 400 + i * 400)),
    ],
  },

  /** The robot waves and blinks. */
  robot: {
    sound: "beep",
    quiet: (svg) => {
      const head = holding(svg, "antenna", "head");
      return [...blink(head, [164, 196], 3700), sway(head, 1.6, 2300, at(180, 108))];
    },
    tap: (svg) => {
      const [left, right] = find(svg, "arm");
      return [
        turns(holding(svg, "antenna", "head"), 2700, [-7, -7, 6, 6], at(180, 106)),
        turns(left, 2700, [24, -10, 24, -10, 20], at(143, 126)),
        turns(right, 2700, [-14, 4, -14, 0], at(217, 126)),
        ...find(svg, "antenna").map((a) => turns(a, 2700, [9, -9, 7, -5], at(180, 46))),
      ];
    },
  },

  /** The brush dips into the colours, one after the other. */
  palette: {
    sound: "pat",
    quiet: (svg) => find(svg, "brush").map((b) => sway(b, 2, 2300, at(284, 34))),
    tap: (svg) => [
      ...find(svg, "brush").map((b) =>
        go(b, 3600, [[0, 0], [6, -76], [6, -66], [-30, -72], [-36, -62], [-58, -42], [-64, -32], [-20, -30], [0, 0]].map(([x, y]) => `translate(${x}px, ${y}px)`), { when: [0, 0.16, 0.22, 0.36, 0.42, 0.56, 0.62, 0.8, 1] }),
      ),
      ...[2, 1, 0].map((n, i) => swell(pieces(svg, "paints")[n], 700, 1.2, "50% 50%", 750 + i * 720)),
    ],
  },

  /** The drums play, and the notes dance. */
  drums: {
    sound: "drum",
    quiet: (svg) => pieces(svg, "notes").map((n, i) => idle(n, [{ transform: "translateY(-2px)" }, { transform: "translateY(3px)" }], 1500 + (i >> 1) * 300)),
    tap: (svg) => [
      ...find(svg, "drum").map((d, i) => {
        const hits = [[0, 0.8], [0.2, 1], [0.4, 1.2, 1.4]][i].map((s) => s / 2);
        const steps = hits.flatMap((h) => [[h, 1], [h + 0.035, 0.93], [h + 0.09, 1]]);
        const all = [...(hits[0] ? [[0, 1]] : []), ...steps, [1, 1]];
        return go(d, 2000, all.map(([, y]) => `scale(${y < 1 ? 1.03 : 1}, ${y})`), { around: at([122, 240, 180][i], 192), when: all.map(([w]) => w) });
      }),
      ...find(svg, "notes").map((n) => go(n, 2000, ["translateY(0)", "translateY(-9px)", "translateY(0)", "translateY(-9px)", "translateY(0)"])),
    ],
  },

  /** A wave runs through the patches of the quilt. */
  quilt: {
    sound: "sweep",
    quiet: (svg) => find(svg, "quilt").map((q) => sway(q, 1.2, 2900, at(180, 34))),
    tap: (svg) => find(svg, "patch").map((p, i) => go(p, 1200, ["scale(1) rotate(0deg)", "scale(0.84) rotate(-5deg)", "scale(1.1) rotate(4deg)", "scale(1) rotate(0deg)"], { delay: (Math.floor(i / 4) + (i % 4)) * 190, when: [0, 0.35, 0.7, 1] })),
  },

  /** The candle flares up, and the doves fly a round. */
  lantern: {
    sound: "wings",
    quiet: (svg) => [...twinkle(svg), ...find(svg, "flame").map((f) => idle(f, [{ transform: "scale(1, 1) rotate(-2deg)" }, { transform: "scale(0.92, 1.1) rotate(2deg)" }], 480, at(180, 120)))],
    tap: (svg) => [
      ...find(svg, "flame").map((f) => go(f, 3200, ["scale(1)", "scale(0.7, 0.6)", "scale(1.15, 1.35)", "scale(0.95, 1.05)", "scale(1.05, 1.2)", "scale(1)"], { around: at(180, 120) })),
      ...find(svg, "dove").flatMap((d, i) => {
        const way = i ? 1 : -1;
        return [go(d, 3200, [[0, 0], [way * 12, -15], [way * 30, -24], [way * 40, -8], [way * 20, 9], [0, 0]].map(([x, y]) => `translate(${x}px, ${y}px)`), { delay: i * 160 }), ...pieces(svg, "dove").slice(i, i + 1).map((w) => go(w, 3200, Array.from({ length: 13 }, (_, n) => (n % 2 ? "scaleY(0.5)" : "scaleY(1)")), { delay: i * 160 }))];
      }),
    ],
  },

  /** The battery fills up, and the bolt flashes. */
  battery: {
    sound: "charge",
    quiet: (svg) => [...find(svg, "bolt").map((b) => idle(b, [{ transform: "scale(1)" }, { transform: "scale(1.04)" }], 1100)), ...find(svg, "sparks").map((s) => idle(s, [{ opacity: 1 }, { opacity: 0.5 }], 900))],
    tap: (svg) => [
      ...find(svg, "cell").map((c, i) => go(c, 2700, ["scaleY(1)", "scaleY(0)", "scaleY(0)", "scaleY(1)", "scaleY(1)"], { around: "50% 100%", when: [0, 0.12, 0.2 + i * 0.12, 0.34 + i * 0.12, 1] })),
      ...find(svg, "bolt").map((b) => go(b, 2700, ["scale(1)", "scale(0.94)", "scale(0.94)", "scale(1.16)", "scale(1)"], { when: [0, 0.12, 0.66, 0.82, 1] })),
      ...find(svg, "sparks").map((s) => go(s, 2700, ["scale(1)", "scale(0.86)", "scale(0.86)", "scale(1.1)", "scale(1)"], { around: at(178, 106), when: [0, 0.12, 0.66, 0.84, 1], seen: [1, 0, 0, 1, 1] })),
    ],
  },

  /** The teddy bear waves. */
  teddy: {
    sound: "hum",
    quiet: (svg) => teddyQuiet(svg, 4500),
    tap: (svg) => [...teddyWave(svg), ...find(svg, "bow").map((b) => turns(b, 2300, [7, -6, 4], at(180, 128))), ...find(svg, "block").map((b, i) => hop(b, 11, "50% 100%", 500 + i * 330))],
  },

  /** The three bears wave, one after the other. */
  teddies: {
    sound: "hum",
    quiet: (svg) => find(svg, "bear").flatMap((b, i) => teddyQuiet(b, 4100 + i * 700)),
    tap: (svg) => find(svg, "bear").flatMap((b, i) => teddyWave(b, [450, 900, 0][i])),
  },
};
