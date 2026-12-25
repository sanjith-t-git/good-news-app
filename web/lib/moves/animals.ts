// Animals, wild and at home.

import { holding } from "../living-parts";
import { after, at, blink, breeze, bubbling, evenly, find, go, heave, hop, idle, REST, sides, sky, still, sway, turns, whole, type Theme } from "./tools";

type Part = SVGGraphicsElement;

const flick = (ears: Element, degrees: number, left: string, right: string, ms = 620, delay = 0) => {
  const [l, r] = sides(ears);
  return [...l.map((e) => turns(e, ms, [-degrees, degrees * 0.4], left, delay)), ...r.map((e) => turns(e, ms, [degrees, -degrees * 0.4], right, delay))];
};

// The same bear, fox, rabbit and cat are in more than one picture, so their moves take the animal.
const foxHead = (fox: Element) => holding(fox, "ears", "");
const catHead = (cat: Element) => holding(cat, "ears", "collar", false);

const foxQuiet = (fox: Element) => [...blink(foxHead(fox), [160.7, 200.7], 4900), ...find(fox, "tail").map((t) => sway(t, 6, 2300, at(228, 188)))];
const foxTurn = (fox: Element, delay = 0) => [
  turns(foxHead(fox), 2100, [-9, -9, 5], at(180, 132), delay),
  ...find(fox, "tail").map((t) => turns(t, 2100, [16, -6, 16, -6, 12], at(226, 190), delay)),
];
const foxTap = (fox: Element, delay = 0) => [
  ...foxTurn(fox, delay),
  ...find(fox, "ears").flatMap((e) => flick(e, 6, at(148, 72), at(212, 72), 700, delay + 500)),
];
const rabbitQuiet = (rabbit: Element) => [
  ...blink(rabbit, [160.7, 190.7], 5300),
  ...find(rabbit, "ears").flatMap((e) => {
    const [l, r] = sides(e);
    return [...l.map((x) => sway(still(x), 4, 2100, at(165, 84))), ...r.map((x) => sway(still(x), 5, 1700, at(186, 84)))];
  }),
];
const rabbitTap = (rabbit: Part, high: number, delay = 0) => [
  hop(rabbit, high, "50% 100%", delay),
  ...find(rabbit, "ears").flatMap((e) => flick(e, 11, at(165, 84), at(186, 84), 720, delay + 160)),
];
const catQuiet = (cat: Element) => [...blink(catHead(cat), [160.9, 200.9], 4700), ...find(cat, "tail").map((t) => sway(t, 7, 2100, at(236, 176)))];

const pigQuiet = (pig: Element, every: number) => [...find(pig, "head").flatMap((h) => blink(h, [42.6], every))];
const sniff = (pig: Part, delay = 0) => find(pig, "head").map((h) => turns(h, 1500, [7, -3, 7, -3, 5], at(14, 0), delay));

/** The rabbit alone: hops on the spot, twice. */
const rabbitWhole = (svg: SVGSVGElement) => holding(svg, "tail", "feet");
/** The bird from its tail to its feet, and the dove to its twig. */
const flyer = (svg: SVGSVGElement, last: string) => holding(svg, "tail", last);

const elephantTap = (e: Part, delay: number) => [
  ...find(e, "trunk").map((t) => go(t, 2600, [REST, "rotate(-58deg)", "rotate(-50deg)", "rotate(-60deg)", "rotate(0deg)"], { around: at(74, -8), delay, when: [0, 0.3, 0.48, 0.64, 1] })),
  ...find(e, "ear").map((x) => turns(x, 2600, [8, -5, 8, -5], at(36, -38), delay)),
];

export const ANIMALS: Theme = {
  /** The chimp tilts its head, and its heart beats on the screen. */
  chimp: {
    sound: "thump",
    quiet: (svg) => [...blink(holding(svg, "ears", "face"), [162, 200], 4300), ...find(svg, "leaves").map((l, i) => sway(l, 1.6, 3600 + i * 500, "50% 100%"))],
    tap: (svg) => [
      turns(holding(svg, "ears", "face"), 2400, [-8, -8, 6, 6], at(180, 144)),
      ...find(svg, "ears").flatMap((e) => flick(e, 8, at(134, 100), at(226, 100), 700, 700)),
      ...find(svg, "heart").map((h) => go(h, 2400, ["scale(1)", "scale(1.16)", "scale(1)", "scale(1.16)", "scale(1)", "scale(1.16)", "scale(1)"], { around: at(180, 190) })),
    ],
  },

  /** The calf shakes its head, and the bell on its collar rings. */
  calf: {
    sound: "bell",
    quiet: (svg) => [
      ...blink(holding(svg, "ears", "tuft"), [175, 219], 4600),
      ...find(svg, "ears").flatMap((e) => {
        const [l, r] = sides(e);
        return [...l.map((x) => sway(still(x), 7, 2300, at(164, 102))), ...r.map((x) => sway(still(x), 7, 2700, at(228, 102)))];
      }),
    ],
    tap: (svg) => [
      turns(holding(svg, "ears", "tuft"), 1900, [7, -7, 6, -5, 3], at(196, 158)),
      ...find(svg, "bell").map((b) => turns(b, 1900, [-6, 7, -6, 4, -2], at(196, 162), 90)),
      ...find(svg, "ears").flatMap((e) => flick(e, 14, at(164, 102), at(228, 102), 800, 250)),
    ],
  },

  /** The dog bounces, wags its tail and lets its ears fly. */
  dog: {
    sound: "hop",
    quiet: (svg) => [
      ...blink(holding(svg, "head", "tongue"), [159, 203], 4400),
      ...find(svg, "tongue").map((t) => idle(t, [{ transform: "scaleY(1)" }, { transform: "scaleY(0.78)" }], 420, "50% 0%")),
    ],
    tap: (svg) => {
      const time = 2200;
      const bounce = (up: number) => Array.from({ length: 9 }, (_, i) => `translateY(${i % 2 ? -up : 0}px) rotate(${i % 2 ? (i % 4 === 1 ? -5 : 5) : 0}deg)`);
      const [left, right] = find(svg, "ear");
      return [
        ...find(svg, "body").map((b) => go(b, time, Array.from({ length: 9 }, (_, i) => `scaleY(${i % 2 ? 1.075 : 1})`), { around: at(180, 222) })),
        ...find(svg, "collar").map((c) => go(c, time, Array.from({ length: 9 }, (_, i) => `translateY(${i % 2 ? -4.5 : 0}px)`))),
        go(holding(svg, "head", "tongue"), time, bounce(6), { around: at(180, 152) }),
        ...find(svg, "tail").map((t) => turns(t, time, [70, 96, 70, 96, 70, 96, 70, 90], at(212, 216))),
        turns(left, time, [16, 0, 16, 0, 16, 0, 12], at(140, 62)),
        turns(right, time, [-16, 0, -16, 0, -16, 0, -12], at(220, 62)),
      ];
    },
  },

  /** The bird hops along its branch with a flutter, and hops back. */
  bird: {
    sound: "chirp",
    quiet: (svg) => [
      ...sky(svg),
      ...(flyer(svg, "feet"), find(svg, "eye")).flatMap((e) => blink(e, [151], 3900)),
      ...find(svg, "tail").map((t) => sway(t, 4, 1700, at(236, 130))),
    ],
    tap: (svg) => {
      const time = 2300;
      return [
        go(flyer(svg, "feet"), time, ["translate(0, 0)", "translate(-13px, -17px)", "translate(-26px, 1px)", "translate(-26px, 1px)", "translate(-13px, -17px)", "translate(0, 0)"], { when: [0, 0.18, 0.35, 0.65, 0.82, 1] }),
        ...find(svg, "wing").map((w) => turns(w, time, [-34, 4, -30, 0, 0, -34, 4, -20], at(196, 104))),
        ...find(svg, "beak").map((b) => go(b, time, ["scaleY(1)", "scaleY(1)", "scaleY(1.35)", "scaleY(1)", "scaleY(1.35)", "scaleY(1)", "scaleY(1)"], { around: at(127, 96) })),
      ];
    },
  },

  /** The dove flies a wide arc with its twig. */
  dove: {
    sound: "wings",
    quiet: (svg) => [
      idle(flyer(svg, "twig"), [{ transform: "translateY(-3px)" }, { transform: "translateY(3px)" }], 1900),
      ...sky(svg),
      ...find(svg, "wing").map((w, i) => sway(w, 6, 1900, i ? at(196, 118) : at(178, 114))),
    ],
    tap: (svg) => {
      const [wide, high] = whole(svg) ? [58, 26] : [10, 9];
      const path = evenly(25, (k) => {
        const a = 2 * Math.PI * k;
        return { transform: `translate(${(-wide * (1 - Math.cos(a)) * 0.5).toFixed(1)}px, ${(-high * Math.sin(a)).toFixed(1)}px) rotate(${(5 * Math.sin(a)).toFixed(1)}deg)` };
      }).map((f) => f.transform as string);
      const flap = (n: number) => Array.from({ length: n * 2 + 1 }, (_, i) => (i % 2 ? "scaleY(0.42) rotate(8deg)" : "scaleY(1) rotate(0deg)"));
      return [go(flyer(svg, "twig"), 3200, path, { around: at(180, 120), ease: "linear" }), ...find(svg, "wing").map((w, i) => go(w, 3200, flap(6), { around: i ? at(196, 120) : at(178, 116), delay: i * 40 }))];
    },
  },

  /** The rabbit hops. */
  rabbit: {
    sound: "hop",
    quiet: (svg) => [...rabbitQuiet(rabbitWhole(svg)), ...sky(svg), ...find(svg, "carrot").map((c) => sway(c, 3, 2600, "0% 100%"))],
    tap: (svg) => {
      const high = 15;
      return [
        go(
          rabbitWhole(svg),
          1700,
          ["translateY(0) scale(1, 1)", "translateY(0) scale(1.05, 0.92)", `translateY(${-high}px) scale(0.98, 1.03)`, "translateY(0) scale(1.05, 0.92)", `translateY(${-high * 0.7}px) scale(0.985, 1.02)`, "translateY(0) scale(1.03, 0.96)", "translateY(0) scale(1, 1)"],
          { around: at(182, 200), when: [0, 0.1, 0.3, 0.5, 0.68, 0.87, 1] },
        ),
        ...find(svg, "ears").flatMap((e) => flick(e, 13, at(165, 84), at(186, 84), 800, 170)),
      ];
    },
  },

  /** The guinea pigs sniff at the leaf, and the one in front nibbles it. */
  guineapigs: {
    sound: "munch",
    quiet: (svg) => find(svg, "guineapig").flatMap((p, i) => [...pigQuiet(p, 4100 + i * 900), sway(still(p), 1.2, 1900 + i * 300, "50% 100%")]),
    tap: (svg) => {
      const [back, front] = find(svg, "guineapig");
      return [
        go(front, 2600, ["translateX(0)", "translateX(9px)", "translateX(9px)", "translateX(0)"], { when: [0, 0.22, 0.78, 1] }),
        ...find(front, "head").map((h) => turns(h, 2600, [9, 9, 3, 9, 3, 9, 3, 5], at(14, 0))),
        ...find(svg, "leaf").map((l) => turns(l, 2000, [0, 0, -7, 5, -7, 5, -4], at(236, 178), 300)),
        hop(back, 9, "50% 100%", 500),
        ...sniff(back, 700),
      ];
    },
  },

  /** The swan swims off, and comes back on the other side. */
  swan: {
    sound: "waves",
    quiet: (svg) => [
      idle(holding(svg, "swan", "head"), [{ transform: "translateY(-1.5px) rotate(-0.8deg)" }, { transform: "translateY(1.5px) rotate(0.8deg)" }], 2400),
      ...find(svg, "lake").map((l) => heave(l)),
      ...breeze(svg, "reeds", 1.6),
    ],
    tap: (svg) => {
      const swan = holding(svg, "swan", "head");
      if (!whole(svg)) return [go(swan, 2400, ["translateX(0) rotate(0deg)", "translateX(9px) rotate(-3deg)", "translateX(5px) rotate(2deg)", "translateX(0) rotate(0deg)"], { around: at(195, 172) })];
      return [
        go(swan, 4600, ["translateX(0)", "translateX(260px)", "translateX(-300px)", "translateX(0)"], {
          when: [0, 0.46, 0.4601, 1],
          ease: ["cubic-bezier(0.5, 0, 0.8, 0.7)", "steps(1, end)", "cubic-bezier(0.2, 0.35, 0.4, 1)"],
        }),
      ];
    },
  },

  /** The bear cub lifts a paw and waves. */
  bearcub: {
    sound: "hum",
    quiet: (svg) => {
      const head = holding(svg, "ears", "paws", false);
      return [...sky(svg), ...blink(head, [160.7, 200.7], 4500), sway(head, 1.6, 2700, at(180, 134))];
    },
    tap: (svg) => {
      const [left, right] = find(svg, "paw");
      return [
        turns(holding(svg, "ears", "paws", false), 2700, [7, 7, 5, 7], at(180, 134)),
        turns(right, 2700, [-98, -128, -100, -128, -104], at(217, 152)),
        turns(left, 2700, [-7, -7, -4], at(143, 152)),
      ];
    },
  },

  /** The whale dives, comes up and blows. */
  whale: {
    sound: "spout",
    quiet: (svg) => {
      const whale = holding(svg, "whale", "sea", false);
      return [
        ...sky(svg),
        ...blink(whale, [124.7], 5100),
        idle(whale, [{ transform: "translateY(-1.5px) rotate(-0.7deg)" }, { transform: "translateY(2px) rotate(0.7deg)" }], 2600),
        ...find(svg, "spout").map((s) => idle(s, [{ transform: "scaleY(0.94)" }, { transform: "scaleY(1.04)" }], 900, "50% 100%")),
        ...find(svg, "sea").map((s) => heave(s)),
      ];
    },
    tap: (svg) => {
      const deep = whole(svg) ? 44 : 7;
      return [
        go(holding(svg, "whale", "sea", false), 3400, ["translateY(0) rotate(0deg)", `translateY(${deep}px) rotate(-7deg)`, "translateY(-7px) rotate(5deg)", "translateY(3px) rotate(-1deg)", "translateY(0) rotate(0deg)"], { around: at(170, 150), when: [0, 0.32, 0.62, 0.82, 1] }),
        ...find(svg, "spout").map((s) => go(s, 3400, ["scale(1, 1)", "scale(0.7, 0)", "scale(0.7, 0)", "scale(1.12, 1.22)", "scale(0.96, 0.9)", "scale(1, 1)"], { around: at(172, 84), when: [0, 0.14, 0.56, 0.72, 0.86, 1] })),
      ];
    },
  },

  /** The fox tilts its head and sweeps its tail. */
  fox: {
    sound: "hum",
    quiet: (svg) => [...foxQuiet(svg), ...sky(svg)],
    tap: (svg) => foxTap(svg),
  },

  /** The elephants lift their trunks, first the big one, then the small one. */
  elephants: {
    sound: "toot",
    quiet: (svg) => [
      ...sky(svg),
      ...find(svg, "elephant").flatMap((e, i) => [
        ...blink(e, [74.5], 4700 + i * 800),
        ...find(e, "ear").map((x) => sway(still(x), 5, 2100 + i * 300, at(36, -38))),
        ...find(e, "tail").map((t) => sway(t, 14, 1500 + i * 200, at(-57, -8))),
      ]),
    ],
    tap: (svg) => find(svg, "elephant").flatMap((e, i) => elephantTap(e, i * 700)),
  },

  /** The friends in the woods stir one after the other: rabbit, fox, bear. */
  woodland: {
    sound: "hop",
    quiet: (svg) => [
      ...sky(svg),
      ...find(svg, "fox").flatMap(foxQuiet),
      ...find(svg, "rabbit").flatMap((r) => blink(r, [160.7, 190.7], 5300)),
      ...find(svg, "bear").flatMap((b) => [...after(find(b, "paws")[0]).flatMap((face) => blink(face, [160.7, 200.7], 4300))]),
    ],
    tap: (svg) => [
      ...find(svg, "rabbit").flatMap((r) => [hop(r, 15, "50% 100%"), ...find(r, "ears").flatMap((e) => flick(e, 11, at(165, 84), at(186, 84), 760, 160))]),
      ...find(svg, "fox").flatMap((f) => foxTurn(f, 450)),
      ...find(svg, "bear").flatMap((b) => [
        ...[holding(b, "ears", "head"), ...after(find(b, "paws")[0])].map((h) => turns(h, 1900, [-7, -7, 4], at(180, 134), 1000)),
      ]),
    ],
  },

  /** The small pets: the rabbit hops, the cat looks round, the guinea pig sniffs. */
  smallpets: {
    sound: "hop",
    quiet: (svg) => [...find(svg, "cat").flatMap(catQuiet), ...find(svg, "rabbit").flatMap(rabbitQuiet), ...find(svg, "guineapig").slice(0, 1).flatMap((p) => pigQuiet(p, 3900))],
    tap: (svg) => [
      ...find(svg, "rabbit").flatMap((r) => rabbitTap(r, 18)),
      ...find(svg, "cat").flatMap((c) => [turns(catHead(c), 1900, [9, 9, -4], at(180, 116), 350), ...find(c, "tail").map((t) => turns(t, 1900, [12, -8, 12, -8], at(236, 176), 350))]),
      ...find(svg, "guineapig").slice(0, 1).flatMap((p) => sniff(p, 1000)),
    ],
  },

  /** Under one roof, the pets tilt their heads in turn, and the heart above them beats. */
  pets: {
    sound: "thump",
    quiet: (svg) => [
      ...["cat", "dog", "rabbit"].flatMap((name, i) => find(svg, name).flatMap((p) => blink(p, [[102.5, 122.5], [171.6, 197.6], [246.5, 266.5]][i], 4100 + i * 700))),
      ...find(svg, "tail").map((t) => sway(t, 9, 1900, at(142, 182))),
    ],
    tap: (svg) => {
      const neck = [at(112, 140), at(184, 130), at(256, 152)];
      return [
        ...["cat", "dog", "rabbit"].flatMap((name, i) => find(svg, name).flatMap((p) => find(p, "head").map((h) => turns(h, 1700, [i === 1 ? 8 : -9, i === 1 ? 8 : -9, i === 1 ? -4 : 5], neck[i], i * 380)))),
        ...find(svg, "heart").map((h) => go(h, 2400, ["scale(1)", "scale(1.3)", "scale(1)", "scale(1.3)", "scale(1)", "scale(1.3)", "scale(1)"])),
      ];
    },
  },

  /** The farm says hello: the cow nods, the sheep and the pig hop, the hens peck. */
  farm: {
    sound: "bell",
    quiet: (svg) => [...sky(svg), ...find(svg, "tail").map((t) => sway(t, 16, 1700, at(41, -8))), ...find(svg, "hen").map((h, i) => sway(still(h), 3, 1500 + i * 260, "50% 100%"))],
    tap: (svg) => [
      ...find(svg, "head").map((h) => turns(h, 1900, [-9, 4, -9, 3], at(-26, -10))),
      ...find(svg, "sheep").map((s) => hop(s, 11, "50% 100%", 350)),
      ...find(svg, "pig").map((p) => hop(p, 9, "50% 100%", 750)),
      ...find(svg, "hen").map((h, i) => turns(h, 1500, [-19, 0, -19, 0, -14], i ? at(238, 212) : at(207, 212), 900 + i * 260)),
    ],
  },

  /** The seahorse swims up and sinks back, with its fin fluttering. */
  seahorse: {
    sound: "bubbles",
    quiet: (svg) => [
      ...bubbling(svg),
      ...find(svg, "seahorse").flatMap((s) => [...blink(s, [181], 4600), idle(s, [{ transform: "translateY(-2.5px)" }, { transform: "translateY(2.5px)" }], 2300)]),
      ...find(svg, "fin").map((f) => idle(f, [{ transform: "scaleX(1)" }, { transform: "scaleX(0.8)" }], 260, "0% 50%")),
      ...find(svg, "grass").map((g) => sway(g, 1.6, 3300, "50% 100%")),
    ],
    tap: (svg) => {
      const up = whole(svg) ? 1 : 0.5;
      return find(svg, "seahorse").map((s) =>
        go(s, 3400, [[0, 0, 0], [-12, -5, -7], [4, -7, 5], [14, 6, 7], [4, 12, -4], [0, 0, 0]].map(([x, y, a]) => `translate(${x * up}px, ${y * up}px) rotate(${a}deg)`), { around: at(185, 100), when: [0, 0.2, 0.42, 0.62, 0.82, 1] }),
      );
    },
  },

  /** The horse tosses its head. */
  horse: {
    sound: "hooves",
    quiet: (svg) => [
      ...sky(svg),
      ...find(svg, "head").flatMap((h) => blink(h, [155, 207], 4800)),
      ...find(svg, "ears").flatMap((e) => {
        const [l, r] = sides(e);
        return [...l.map((x) => sway(still(x), 6, 1900, at(156, 50))), ...r.map((x) => sway(still(x), 6, 2300, at(204, 50)))];
      }),
    ],
    tap: (svg) => [
      ...find(svg, "head").map((h) => go(h, 2100, ["translateY(0) rotate(0deg)", "translateY(5px) rotate(-7deg)", "translateY(0) rotate(6deg)", "translateY(5px) rotate(-6deg)", "translateY(0) rotate(4deg)", "translateY(0) rotate(0deg)"], { around: at(180, 168) })),
      ...find(svg, "ears").flatMap((e) => flick(e, 12, at(156, 50), at(204, 50), 700, 500)),
    ],
  },

  /** The horse lowers its head, scrapes with a hoof and swishes its tail. */
  horsefield: {
    sound: "hooves",
    quiet: (svg) => [...sky(svg), ...find(svg, "neck").flatMap((n) => [...blink(n, [112.7], 4600), sway(n, 1.6, 2700, at(166, 126))]), ...find(svg, "tail").map((t) => sway(t, 6, 1900, at(254, 112)))],
    tap: (svg) => [
      ...find(svg, "neck").map((n) => turns(n, 2700, [-15, -13, -15, 4], at(166, 126))),
      ...find(svg, "leg").map((l) => turns(l, 2700, [0, 20, -4, 20, -4, 0], at(146, 144))),
      ...find(svg, "tail").map((t) => turns(t, 2700, [-15, 5, -15, 5, -8], at(254, 112))),
    ],
  },

  /** The otter throws its shell up and catches it. */
  otter: {
    sound: "waves",
    quiet: (svg) => [
      ...sky(svg),
      ...find(svg, "otter").flatMap((o) => [...blink(o, [100.7, 136.7], 4400), idle(o, [{ transform: "translateY(-1.5px) rotate(-0.8deg)" }, { transform: "translateY(2px) rotate(0.8deg)" }], 2500)]),
      ...find(svg, "waves").map((w) => heave(w, 3, 2800)),
      ...find(svg, "lake").map((l) => heave(l)),
    ],
    tap: (svg) => {
      const [left, right] = find(svg, "paw");
      const lift = (a: number) => ["translateY(0) rotate(0deg)", "translateY(3px) rotate(0deg)", `translateY(-9px) rotate(${a}deg)`, "translateY(-3px) rotate(0deg)", "translateY(3px) rotate(0deg)", "translateY(0) rotate(0deg)"];
      const how = { when: [0, 0.14, 0.3, 0.5, 0.82, 1] };
      return [
        ...find(svg, "shell").map((s) =>
          go(s, 1900, ["translateY(0) rotate(0deg)", "translateY(3px) rotate(0deg)", "translateY(-52px) rotate(180deg)", "translateY(3px) rotate(360deg)", "translateY(0) rotate(360deg)"], { when: [0, 0.14, 0.48, 0.82, 1], ease: ["ease-in-out", "cubic-bezier(0.2, 0.5, 0.5, 1)", "cubic-bezier(0.5, 0, 0.8, 0.5)", "ease-out"] }),
        ),
        go(left, 1900, lift(-14), how),
        go(right, 1900, lift(14), how),
      ];
    },
  },

  /** The fish swim off and come back in from the other side. */
  reef: {
    sound: "bubbles",
    quiet: (svg) => [
      ...bubbling(svg),
      ...find(svg, "fish").map((f, i) => idle(still(f), [{ transform: "translateY(-3px)" }, { transform: "translateY(3px)" }], 1700 + i * 400)),
      ...find(svg, "tail").map((t) => idle(t, [{ transform: "scaleX(1)" }, { transform: "scaleX(0.72)" }], 330, "100% 50%")),
      ...breeze(svg, "seaweed", 1.4),
    ],
    tap: (svg) =>
      find(svg, "fish").map((f, i) => {
        const [out, from] = [[270, -260], [-320, 180], [320, -170]][i];
        return go(f, 3900 + i * 200, ["translate(0, 0)", `translate(${out}px, ${i === 1 ? 12 : -10}px)`, `translate(${from}px, ${i === 1 ? -8 : 10}px)`, "translate(0, 0)"], {
          delay: i * 160,
          when: [0, 0.45, 0.4501, 1],
          ease: ["cubic-bezier(0.5, 0, 0.8, 0.7)", "steps(1, end)", "cubic-bezier(0.2, 0.35, 0.4, 1)"],
        });
      }),
  },
};

