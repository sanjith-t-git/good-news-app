// Paper shapes the treehouse is made of. Each has a flat shadow shape under it, which a phone can
// move and zoom smoothly, unlike a blurred one.

import { useWide } from "@/lib/layout";

const SHADE = { fill: "#1d1509", opacity: 0.24 } as const;

export function Paper({ d, fill, drop = 3 }: { d: string; fill: string; drop?: number }) {
  return (
    <>
      <path d={d} {...SHADE} transform={`translate(1 ${drop})`} />
      <path d={d} fill={fill} />
    </>
  );
}

export function Board(p: { x: number; y: number; w: number; h: number; fill: string; r?: number }) {
  const size = { x: p.x, y: p.y, width: p.w, height: p.h, rx: p.r ?? 2 };
  return (
    <>
      <rect {...size} {...SHADE} transform="translate(1 3)" />
      <rect {...size} fill={p.fill} />
    </>
  );
}

const PINE = [
  [0, -41], [6.5, -25], [3.3, -25], [9.5, -12.6], [4.8, -12.6], [12, 0],
  [-12, 0], [-4.8, -12.6], [-9.5, -12.6], [-3.3, -25], [-6.5, -25],
];

export function Pine({ x, y, h, fill }: { x: number; y: number; h: number; fill: string }) {
  const k = h / 41;
  const points = PINE.map(([px, py]) => `${(x + px * k).toFixed(1)} ${(y + py * k).toFixed(1)}`);
  return <Paper d={`M${points.join("L")}Z`} fill={fill} />;
}

type Spot = { x: number; y: number; s: number; fill: string };

const scaled = (s: number, steps: number[][]) =>
  steps.map((step) => `q${step.map((n) => (n * s).toFixed(1)).join(" ")}`).join("");

/** A tuft of leaves in the tree. */
export function Leaves({ x, y, s, fill }: Spot) {
  const edge = scaled(s, [
    [-26, -30, 10, -42], [8, -34, 46, -24], [36, -18, 52, 14],
    [34, 10, 18, 40], [-10, 26, -48, 18], [-40, 20, -78, -6],
  ]);
  return <Paper d={`M${x - 60 * s} ${y + 10 * s}${edge}z`} fill={fill} />;
}

export function Bush({ x, y, s, fill }: Spot) {
  const edge = scaled(s, [[-6, -18, 12, -19], [4, -16, 20, -11], [18, -5, 20, 12], [14, 2, 8, 18]]);
  return <Paper d={`M${x - 30 * s} ${y}${edge}z`} fill={fill} />;
}

/** How far the land and the sky go on a wide screen, where a tall tree is drawn small. A phone only
 * ever sees the middle. The far ends are whole pairs of waves away, so that the middle stays the same. */
const WAVE = 520;
const FAR = [-900 - 6 * WAVE, 1180 + 6 * WAVE];

/** A hill that runs across the whole picture, far past the sides of the screen. */
export function Hill({ y, rise, fill, flip = false }: { y: number; rise: number; fill: string; flip?: boolean }) {
  const up = flip ? -rise : rise;
  const [from, to] = useWide() ? FAR : [-900, 1700];
  const waves = Array.from({ length: (to - from) / WAVE - 1 }, (_, i) => `T${from + (i + 2) * WAVE} ${y}`);
  return (
    <Paper
      d={`M${from} ${y}Q${from + WAVE / 2} ${y - up} ${from + WAVE} ${y}${waves.join("")}V${y + 900}H${from}Z`}
      fill={fill}
      drop={-4}
    />
  );
}

/** Numbers that look random but are the same each time, so a drawing never changes by itself. */
export function* scatter(seed: number): Generator<number, never> {
  let a = seed;
  for (;;) {
    a = (a * 1103515245 + 12345) % 2147483648;
    yield a / 2147483648;
  }
}

/** Small leaves over a crown, all in one shape so that a phone draws them quickly. */
export function Flecks(p: { x: number; y: number; w: number; h: number; n: number; fill: string; seed?: number }) {
  const next = scatter(p.seed ?? 7);
  const r = () => next.next().value;
  const leaves = Array.from({ length: p.n }, () => {
    const angle = r() * Math.PI * 2;
    const far = Math.sqrt(r());
    const x = (p.x + Math.cos(angle) * far * p.w).toFixed(0);
    const y = (p.y + Math.sin(angle) * far * p.h).toFixed(0);
    return r() > 0.5 ? `M${x} ${y}q9-9 18 0q-9 8-18 0z` : `M${x} ${y}q-1-12 10-14q2 12-10 14z`;
  });
  return <path d={leaves.join("")} fill={p.fill} />;
}

export function Flower({ x, y, h, fill }: { x: number; y: number; h: number; fill: string }) {
  const top = y - h;
  return (
    <>
      <path d={`M${x} ${y}V${top}M${x} ${y - h * 0.4}q7-1 9-8`} stroke="#3e7a5c" strokeWidth={2.5} fill="none" />
      <path
        d={[[0, -5], [5, 0], [0, 5], [-5, 0]].map(([dx, dy]) => `M${x + dx - 4.5} ${top + dy}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0`).join("")}
        fill={fill}
      />
      <circle cx={x} cy={top} r={3.4} fill="#f2be3a" />
    </>
  );
}

export const Grass = ({ x, y, fill }: { x: number; y: number; fill: string }) => (
  <path d={`M${x - 12} ${y}q1-12-5-18q10 5 11 15q0-14 4-23q5 10 3 23q4-9 11-13q-5 8-4 16z`} fill={fill} />
);

export function Ladder({ from: [x1, y1], to: [x2, y2] }: { from: [number, number]; to: [number, number] }) {
  const steps = Math.round(Math.abs(y2 - y1) / 13);
  const rungs = Array.from({ length: steps - 1 }, (_, i) => {
    const t = (i + 1) / steps;
    return `M${(x1 + (x2 - x1) * t - 9).toFixed(1)} ${(y1 + (y2 - y1) * t).toFixed(1)}h18`;
  });
  return (
    <g stroke="#c99a63" fill="none">
      <path d={`M${x1 - 9} ${y1}L${x2 - 9} ${y2}M${x1 + 9} ${y1}L${x2 + 9} ${y2}`} strokeWidth={5} />
      <path d={rungs.join("")} strokeWidth={4} />
    </g>
  );
}

/** Warm light around a window. */
export const Glow = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <circle cx={x} cy={y} r={r} fill="url(#house-glow)" opacity={0.6} />
);

/** The sky is measured from the ground up, so that it looks the same over a small and a tall tree,
 * and a climb goes up into its darker part. */
export function Sky({ ground, height }: { ground: number; height: number }) {
  const [from, to] = useWide() ? FAR : [-900, 1290];
  return (
    <>
      <defs>
        <linearGradient id="house-sky" gradientUnits="userSpaceOnUse" x1="0" y1={ground - 1300} x2="0" y2={ground - 130}>
          <stop offset="0" stopColor="var(--sky-top)" />
          <stop offset="0.58" stopColor="var(--sky-mid)" />
          <stop offset="0.82" stopColor="var(--sky-warm)" />
          <stop offset="1" stopColor="var(--sky-low)" />
        </linearGradient>
        <radialGradient id="house-glow">
          <stop offset="0" stopColor="#ffe9a8" />
          <stop offset="1" stopColor="#ffd36a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x={from} y={-900} width={to - from} height={height + 900} fill="url(#house-sky)" />
    </>
  );
}

/** Stars, thinner towards the ground. */
export function Stars({ ground, n, low = 320 }: { ground: number; n: number; low?: number }) {
  const next = scatter(11);
  const r = () => next.next().value;
  const wide = useWide();
  const stars = Array.from({ length: wide ? n * 5 : n }, (_, i) => {
    // The first ones are over the tree, and the rest to both sides of it.
    const across = r() * 1230;
    const x = Math.round(i < n ? -420 + across : i % 2 ? -420 - across * 2 : 810 + across * 2);
    const y = Math.round(ground - low - r() ** 0.8 * (ground - low));
    const s = (1.2 + r() * 2).toFixed(1);
    return `M${x} ${y}a${s} ${s} 0 1 0 .1 0`;
  });
  return <path d={stars.join("")} fill="#fff3d6" opacity={0.9} />;
}

/** A long, thin cloud that catches the light from below. */
export const Streak = ({ x, y, s, fill, opacity = 0.6 }: Spot & { opacity?: number }) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M-100 10q24-14 52-9q18-16 46-6q26-12 44 2q30-6 60 13q-100 7-202 0z"
    fill={fill}
    opacity={opacity}
  />
);

/** A tall summer cloud, lit from one side. */
export const Cumulus = ({ x, y, s }: Omit<Spot, "fill">) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-84 20q-14-28 14-34q0-30 32-28q16-30 46-12q30-8 32 22q34 0 32 28q18 4 12 24z" fill="#fffdf5" />
    <path d="M-84 20q-6-16 8-22q16 12 34 2q14 16 38 6q22 14 42-2q18 10 34-8q18 4 12 24z" fill="#cfe6e6" />
  </g>
);

/** One color for each month's room, from January. */
export const WALLS = [
  "#7f9db0", "#c78a86", "#9db07f", "#d8b25a", "#7fae92", "#dd9a5b",
  "#5f9c9c", "#d8845c", "#b5864f", "#bb6a3c", "#8d7160", "#4f7a62",
];
