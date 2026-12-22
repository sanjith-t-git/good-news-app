// The forest of a page header on tablets and laptops. The phone's drawing would have to be stretched
// for these, so this one is as long as a screen can be, with trees of the same cut.

const LONG = 3000;
const HILLS = [
  { y: 88, wave: 172, high: 12, color: "var(--tree-1)" },
  { y: 118, wave: 206, high: 12, color: "var(--tree-2)" },
  { y: 146, wave: 188, high: 13, color: "var(--tree-3)" },
  { y: 172, wave: 224, high: 13, color: "var(--bg)" },
] as const;
/** For every hill but the last: how far apart its groups of trees are, and how tall trees are. */
const GROWS = [
  { step: 112, tall: [38, 52] },
  { step: 128, tall: [46, 72] },
  { step: 146, tall: [50, 80] },
] as const;
/** Corners of a tree with its tip at 0,0. */
const TREE = [[0, 0], [6.5, 15.8], [3.3, 15.8], [9.5, 28.2], [4.8, 28.2], [11.9, 41], [-11.9, 41], [-4.8, 28.2], [-9.5, 28.2], [-3.3, 15.8], [-6.5, 15.8]];
const treePath = (x: number, y: number, size: number) => `M${TREE.map(([a, b]) => `${(x + a * size).toFixed(1)} ${(y + b * size).toFixed(1)}`).join(" ")}Z`;

/** Always the same numbers, so that the server and the browser draw the same forest. */
function dice(seed: number) {
  let n = seed;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

type Hill = (typeof HILLS)[number];
const START = -40;
const hillPath = (h: Hill) =>
  `M${START} ${h.y}q${h.wave / 2} ${-h.high * 2} ${h.wave} 0${`t${h.wave} 0`.repeat(Math.ceil((LONG + 80) / h.wave))}V260H${START}Z`;
/** How high the hill is at x. Its waves go up and down in turn. */
function heightAt(h: Hill, x: number) {
  const n = (x - START) / h.wave;
  const t = n % 1;
  return h.y + (Math.floor(n) % 2 ? 1 : -1) * 4 * h.high * t * (1 - t);
}

const TREES = GROWS.map(({ step, tall }, i) => {
  const r = dice(97 + i * 31);
  const all: string[] = [];
  for (let x = 10 + i * 37; x < LONG; x += step * (0.72 + r() * 0.6)) {
    const many = 1 + Math.floor(r() * 3);
    for (let k = 0; k < many; k++) {
      const at = x + k * (17 + r() * 9);
      const size = (tall[0] + r() * (tall[1] - tall[0]) * (k === 1 || many === 1 ? 1 : 0.5)) / 41;
      const foot = Math.max(heightAt(HILLS[i], at - 9 * size), heightAt(HILLS[i], at + 9 * size));
      all.push(treePath(at, foot + 3 - 41 * size, size));
    }
  }
  return all.join("");
});
/** Each hill and its trees as one shape. */
const SHAPES = HILLS.map((h, i) => hillPath(h) + (TREES[i] ?? ""));

export function WideForest({ className, id = "wide-trees", sun = 700 }: { className: string; /** Its own for each one on a page. */ id?: string; sun?: number }) {
  return (
    <svg viewBox={`0 0 ${LONG} 220`} preserveAspectRatio="xMinYMax slice" aria-hidden="true" className={className}>
      <circle cx={sun + 0.8} cy="74.6" r="33" fill="#1d1509" opacity="0.2" />
      <circle cx={sun} cy="72" r="32" fill="var(--sky-light)" />
      {/* The shadow is the same shape again, a little lower. A blurred one made Safari stand still for
          more than a second, because it blurs the whole forest at once. */}
      {HILLS.map((h, i) => (
        <g key={h.y}>
          <defs>
            <path id={`${id}-${i}`} d={SHAPES[i]} />
          </defs>
          <use href={`#${id}-${i}`} x="0.9" y="2.8" fill="#1d1509" stroke="#1d1509" strokeWidth="2.4" strokeLinejoin="round" opacity="0.1" />
          <use href={`#${id}-${i}`} x="0.7" y="1.7" fill="#1d1509" opacity="0.18" />
          <use href={`#${id}-${i}`} fill={h.color} />
        </g>
      ))}
    </svg>
  );
}
