import type { ReactNode } from "react";
import { inWindow, shapeOf, type Room } from "@/lib/house";
import { useWide } from "@/lib/layout";
import type { Picture } from "@/lib/present";
import { Board, Flecks, Flower, Glow, Grass, Hill, Leaves, Paper, Pine } from "./paper";

// What every look of the tree is put together from.

export const STEP = 176;
export const heightOf = (rooms: number) => STEP * (rooms + 1) + 530;
/** The middle of a house's doorstep. The first month is the lowest. */
export const place = (i: number, ground: number): [number, number] => [i % 2 ? 292 : 98, ground - 110 - i * STEP];
/** The space beside the trunk, across from a house. */
export const beside = (i: number, ground: number) => ({ x: i % 2 ? 78 : 312, y: place(i, ground)[1] });

export type View = { rooms: Room[]; height: number; ground: number };
type At = { x: number; y: number };

/** A moving part, placed in the same units as the tree. */
export function Live(p: { x: number; y: number; w: number; h: number; move: string; delay?: number; secs?: number; children: ReactNode }) {
  const unit = (n: number) => `calc(var(--u) * ${n})`;
  return (
    <svg
      viewBox={`0 0 ${p.w} ${p.h}`}
      className={`live live-${p.move}`}
      style={{ left: unit(p.x), top: unit(p.y), width: unit(p.w), height: unit(p.h), animationDelay: `${-(p.delay ?? 0)}s`, animationDuration: p.secs ? `${p.secs}s` : undefined }}
    >
      {p.children}
    </svg>
  );
}

const ANIMALS: Picture[] = [
  "bearcub", "dog", "cat", "rabbit", "turtle", "guineapigs", "swan", "chimp", "fox", "calf", "elephants",
];
// In front of the tree, on both sides of the path.
const SPOTS = [[134, 104], [4, 142], [336, 62], [402, 116], [-62, 96], [470, 70]];

/** Animals from the stories the reader kept live around the tree. */
export function Neighbors({ rooms, ground }: View) {
  const seen = new Set<string>();
  const animals = rooms
    .flatMap((r) => r.weeks.flat())
    .reverse()
    .filter((t) => {
      if (t.kind !== "souvenir" || !ANIMALS.includes(t.picture) || seen.has(t.picture)) return false;
      return seen.add(t.picture);
    });
  return animals.slice(0, SPOTS.length).map((t, i) => {
    const [x, down] = SPOTS[i];
    const [w, h] = shapeOf(t.picture)!;
    const size = Math.min(72 / h, 96 / w);
    return (
      <g key={t.story}>
        <image href={`/souvenirs/${t.picture}.svg`} x={x - (w * size) / 2} y={ground + down - h * size} width={w * size} height={h * size} />
        <Grass x={x - 20} y={ground + down + 3} fill="var(--leaf-lit)" />
        <Grass x={x + 22} y={ground + down + 4} fill="var(--leaf-lit)" />
      </g>
    );
  });
}

const FAR_PINES = [-420, -360, -310, -250, -196, -130, -70, -20, 40, 352, 400, 462, 520, 590, 650, 716, 780];

/** More of them, for a wide screen. */
const SIDE_PINES = Array.from({ length: 70 }, (_, i) => (i % 2 ? 840 : -480) + (i % 2 ? 1 : -1) * ((i >> 1) * 64 + ((i * 29) % 34)));

/** The land behind the tree. `low` keeps it flat and open on the right, for the sun to come up. */
export function Hills({ ground, low = false }: { ground: number; low?: boolean }) {
  const all = useWide() ? [...FAR_PINES, ...SIDE_PINES] : FAR_PINES;
  const pines = low ? all.filter((x) => x < 60 || x > 440) : all;
  return (
    <>
      {!low && <Hill y={ground - 190} rise={90} fill="var(--woods-0)" />}
      <Hill y={ground - 120} rise={low ? 34 : 60} fill="var(--woods-1)" flip />
      {pines.map((x, i) => (
        <Pine key={x} x={x} y={ground - 92 + (i % 3) * 8} h={84 + ((i * 37) % 70)} fill="var(--woods-1)" />
      ))}
      <Hill y={ground - 50} rise={34} fill="var(--woods-2)" />
      {all.filter((x, i) => i % 3 === 1 && Math.abs(x - 195) > (low ? 290 : 190)).map((x, i) => (
        <Pine key={x} x={x + 30} y={ground - 30} h={150 + ((i * 53) % 50)} fill="var(--woods-2)" />
      ))}
    </>
  );
}

const TRUNK = (g: number) =>
  `M96 ${g + 14}Q150 ${g - 40} 154 ${g - 220}L160 190H232L238 ${g - 220}Q240 ${g - 40} 296 ${g + 14}Q240 ${g + 2} 216 ${g + 18}Q196 ${g + 2} 172 ${g + 18}Q140 ${g + 2} 96 ${g + 14}Z`;

function Bark({ ground, top }: { ground: number; top: number }) {
  const rows = Math.floor((ground - top) / 92);
  return (
    <path
      d={Array.from({ length: rows }, (_, i) => {
        const y = ground - 60 - i * 92;
        return `M${172 + (i % 3) * 6} ${y}q-5-28 2-56M${214 - (i % 2) * 8} ${y - 30}q6-30-1-60M${194 + (i % 2) * 5} ${y - 8}q3-14 0-30`;
      }).join("")}
      stroke="var(--wood-dark)"
      strokeWidth={4}
      strokeLinecap="round"
      fill="none"
      opacity={0.7}
    />
  );
}

function Crown({ lit, petals }: { lit: number; petals?: string }) {
  return (
    <>
      <Leaves x={-60} y={372} s={3.1} fill="var(--woods-2)" />
      <Leaves x={450} y={372} s={3.1} fill="var(--woods-2)" />
      <Leaves x={195} y={280} s={5.4} fill="var(--woods-2)" />
      <Leaves x={-90} y={356} s={2} fill="var(--woods-3)" />
      <Leaves x={486} y={352} s={2} fill="var(--woods-3)" />
      <Flecks x={-80} y={334} w={110} h={62} n={34} fill="var(--leaf-lit)" seed={21} />
      <Flecks x={476} y={330} w={110} h={62} n={34} fill="var(--leaf-lit)" seed={22} />
      <Leaves x={40} y={300} s={1.9} fill="var(--woods-3)" />
      <Leaves x={350} y={296} s={2} fill="var(--woods-3)" />
      <Leaves x={200} y={214} s={2.9} fill="var(--woods-3)" />
      <Leaves x={130} y={360} s={1.3} fill="var(--woods-3)" />
      <Leaves x={270} y={352} s={1.2} fill="var(--woods-3)" />
      <Flecks x={195} y={220} w={240} h={110} n={lit} fill="var(--leaf-lit)" />
      {petals && <Flecks x={195} y={270} w={260} h={120} n={90} fill={petals} seed={31} />}
    </>
  );
}

/** Branches with leaves that hold up the houses. */
function Branches({ rooms, ground, petals }: View & { petals?: string }) {
  return rooms.map((room, i) => {
    const [x, y] = place(i, ground);
    const side = i % 2 ? 1 : -1;
    return (
      <g key={room.key}>
        <Paper d={`M${195 + side * 20} ${y + 84}Q${195 + side * 70} ${y + 62} ${x + side * 46} ${y + 8}l${side * 14} 4Q${195 + side * 96} ${y + 84} ${195 + side * 20} ${y + 116}Z`} fill="var(--wood)" />
        <Leaves x={x + side * 78} y={y - 34} s={1.25} fill="var(--woods-2)" />
        <Leaves x={x + side * 104} y={y + 24} s={0.95} fill="var(--woods-3)" />
        <Flecks x={x + side * 100} y={y - 12} w={46} h={48} n={16} fill="var(--leaf-lit)" seed={i + 3} />
        {petals && <Flecks x={x + side * 98} y={y - 16} w={52} h={50} n={14} fill={petals} seed={i + 13} />}
      </g>
    );
  });
}

/** A bare branch across from a house, to hang things on. */
export function Beam({ i, ground }: { i: number; ground: number }) {
  const { x, y } = beside(i, ground);
  const out = x < 195 ? -1 : 1;
  return (
    <Paper d={`M${195 + out * 30} ${y - 92}Q${x} ${y - 112} ${x + out * 70} ${y - 100}l0 8Q${x} ${y - 98} ${195 + out * 30} ${y - 72}Z`} fill="var(--wood)" />
  );
}

/** The tree itself, with or without blossom. */
export function Trunk({ petals, beams = true, ...view }: View & { petals?: string; beams?: boolean }) {
  const { ground, rooms } = view;
  return (
    <>
      <Paper d={TRUNK(ground)} fill="var(--wood)" />
      <Bark ground={ground} top={310} />
      <Branches {...view} petals={petals} />
      {beams && rooms.map((room, i) => <Beam key={room.key} i={i} ground={ground} />)}
      <g transform="translate(0 -110)">
        <Crown lit={150} petals={petals} />
      </g>
    </>
  );
}

// ------------------------------------------------------------------ in the branches

const Rope = ({ d }: { d: string }) => <path d={d} stroke="var(--wood-lit)" strokeWidth={3} fill="none" />;

export const BirdHouse = ({ x, y }: At) => (
  <>
    <Rope d={`M${x - 4} ${y - 100}v34`} />
    <Paper d={`M${x - 32} ${y - 48}L${x - 4} ${y - 72}L${x + 24} ${y - 48}Z`} fill="var(--roof-1)" />
    <Board x={x - 24} y={y - 48} w={40} h={38} fill="#e9c48c" />
    <circle cx={x - 4} cy={y - 32} r={8} fill="#54351f" />
    <Board x={x - 30} y={y - 12} w={52} h={6} fill="var(--wood-lit)" />
  </>
);

export const Hammock = ({ x, y }: At) => (
  <>
    <Paper d={`M${x - 50} ${y - 98}l-4 22Q${x} ${y - 22} ${x + 54} ${y - 76}l-4-22l-4 2l2 14Q${x} ${y - 44} ${x - 48} ${y - 82}l2-14z`} fill="#e9a35b" />
    <path d={`M${x - 46} ${y - 70}Q${x} ${y - 34} ${x + 46} ${y - 70}`} stroke="#fffaf0" strokeWidth={4} strokeDasharray="8 7" fill="none" />
  </>
);

export const Plants = ({ x, y }: At) =>
  [-34, 2, 38].map((dx, k) => {
    const top = y - 74 + (k % 2) * 16;
    return (
      <g key={dx}>
        <Rope d={`M${x + dx} ${y - 98}v${24 + (k % 2) * 16}`} />
        <Paper d={`M${x + dx - 13} ${top}h26l-5 20h-16z`} fill={["#d4573f", "#f2be3a", "#5f8ca0"][k]} />
        <Leaves x={x + dx} y={top + 2} s={0.3} fill="var(--leaf-lit)" />
        <path d={`M${x + dx - 9} ${top + 18}q-8 14-2 24M${x + dx + 9} ${top + 18}q8 10 3 20`} stroke="var(--leaf-lit)" strokeWidth={4} fill="none" strokeLinecap="round" />
      </g>
    );
  });

/** A ledge of its own beside the trunk, for something to stand on. */
function Ledge({ i, ground, children }: { i: number; ground: number; children: ReactNode }) {
  const { x, y } = beside(i, ground);
  const out = x < 195 ? -1 : 1;
  return (
    <>
      <Board x={Math.min(x, x + out * 50) - 30} y={y - 4} w={110} h={9} fill="var(--wood)" />
      <Paper d={`M${195 + out * 30} ${y + 46}L${x + out * 20} ${y + 4}h${out * 12}L${195 + out * 30} ${y + 62}Z`} fill="var(--wood-dark)" />
      {children}
    </>
  );
}

export function ReadingCorner({ i, ground }: { i: number; ground: number }) {
  const { x, y } = beside(i, ground);
  return (
    <Ledge i={i} ground={ground}>
      <Paper d={`M${x - 20} ${y - 4}v-26q0-12 12-12t12 12v10h22q8 0 8 8v8z`} fill="#d4573f" />
      {[0, 1, 2, 3].map((k) => (
        <Board key={k} x={x + 42} y={y - 12 - k * 8} w={26 - (k % 2) * 5} h={7} fill={["#3e7a5c", "#f2be3a", "#5f8ca0", "#d4573f"][k]} />
      ))}
    </Ledge>
  );
}

export function Telescope({ i, ground }: { i: number; ground: number }) {
  const { x, y } = beside(i, ground);
  const out = x < 195 ? -1 : 1;
  return (
    <Ledge i={i} ground={ground}>
      <path d={`M${x} ${y - 34}l-14 30M${x} ${y - 34}l14 30M${x} ${y - 34}v30`} stroke="var(--wood-lit)" strokeWidth={4} strokeLinecap="round" />
      <g transform={`translate(${x} ${y - 38}) scale(${out} 1) rotate(-32)`}>
        <Board x={-30} y={-6} w={22} h={12} fill="#c98a3c" />
        <Board x={-10} y={-8} w={30} h={16} fill="#e6b455" />
        <Board x={18} y={-10} w={26} h={20} fill="#c98a3c" r={3} />
        <rect x={41} y={-10} width={5} height={20} rx={2} fill="#d9f4ff" />
      </g>
    </Ledge>
  );
}

export const Washing = () => (
  <>
    <path d="M2 4Q66 22 130 4" stroke="var(--wood-lit)" strokeWidth={3} fill="none" />
    <path d="M14 9l12 4l8-1l10 4l-5 13l-6-2v24l-24-5v-22l-6 0z" fill="#d4573f" />
    <path d="M56 15h22l2 36h-8l-4-22l-5 22h-9z" fill="#5f8ca0" />
    <path d="M92 14h26v32h-26z" fill="#fffaf0" />
    <path d="M92 22h26M92 32h26" stroke="#f2be3a" strokeWidth={4} />
  </>
);

export const Swing = () => (
  <>
    <path d="M40 2v62M92 2v62" stroke="var(--wood-lit)" strokeWidth={3} />
    <path d="M32 62h68v8h-68z" fill="#8a5a3a" />
  </>
);

/** Fireflies in a jar. */
export const Jar = () => (
  <>
    <path d="M20 0v15" stroke="#0b1230" strokeWidth={2.5} />
    <circle cx={20} cy={36} r={20} fill="#c9ff9a" opacity={0.2} />
    <path d="M10 22q0-5 5-5h10q5 0 5 5v25q0 6-6 6h-8q-6 0-6-6z" fill="#b9e6e0" opacity={0.45} />
    <path d="M13 13h14v5h-14z" fill="#c98a3c" />
    <path d="M16 32a3 3 0 1 0 .1 0M24 38a3 3 0 1 0 .1 0M17 43a2.4 2.4 0 1 0 .1 0M25 27a2.2 2.2 0 1 0 .1 0" fill="#eaffb0" />
  </>
);

export const Lantern = () => (
  <>
    <path d="M20 0v14" stroke="#1a1420" strokeWidth={2.5} />
    <circle cx={20} cy={36} r={20} fill="#ffd36a" opacity={0.25} />
    <path d="M12 14h16v5h-16zM13 50h14v4h-14z" fill="#4a3226" />
    <path d="M11 19h18q5 15 0 31h-18q-5-16 0-31z" fill="#ffb45e" />
    <path d="M20 19v31M13 34h14" stroke="#e07f3c" strokeWidth={2} />
  </>
);

/** A hanging line from one side to the other, and the points along it. */
function line([x1, y1]: [number, number], [x2, y2]: [number, number], dip: number) {
  const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2 + dip * 2];
  const bend = (t: number, a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c;
  return {
    d: `M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}`,
    at: (t: number) => [bend(t, x1, mx, x2), bend(t, y1, my, y2)] as const,
  };
}

const BULBS = ["#ffd36a", "#ff9d6e", "#ffe9a8", "#f7b0a0"];
const FLAGS = ["#d4573f", "#fffaf0", "#f2be3a", "#3f8fa8"];
type Hung = { from: [number, number]; to: [number, number]; flags?: boolean; colors?: string[] };

/** A string of lights, or of little flags. */
function Garland({ from, to, flags, colors = flags ? FLAGS : BULBS }: Hung) {
  const { d, at } = line(from, to, 34);
  return (
    <>
      <path d={d} stroke={flags ? "#fffaf0" : "#1a1420"} strokeWidth={2.5} fill="none" />
      {Array.from({ length: 9 }, (_, i) => {
        const [x, y] = at((i + 0.5) / 9);
        const fill = colors[i % colors.length];
        if (flags) return <path key={i} d={`M${x - 9} ${y}h18l-9 19z`} fill={fill} />;
        return (
          <g key={i}>
            <circle cx={x} cy={y + 7} r={13} fill={fill} opacity={0.22} />
            <circle cx={x} cy={y + 7} r={5} fill={fill} />
          </g>
        );
      })}
    </>
  );
}

/** Garlands from house to house, and two under the crown. */
export function Garlands({ rooms, ground, ...how }: View & Pick<Hung, "flags" | "colors">) {
  const look = { flags: how.flags, colors: how.colors };
  return (
    <>
      {rooms.slice(1).map((room, i) => {
        const [x1, y1] = place(i, ground);
        const [x2, y2] = place(i + 1, ground);
        const side = i % 2 ? -1 : 1;
        return <Garland key={room.key} from={[x1 - 78 * side, y1 - 66]} to={[x2 + 78 * side, y2 + 14]} {...look} />;
      })}
      <Garland from={[-60, 262]} to={[195, 220]} {...look} />
      <Garland from={[195, 220]} to={[450, 262]} {...look} />
    </>
  );
}

export const Puff = () => (
  <path d="M5 25q-5-9 5-11q1-10 11-8q9 1 7 9q6 5-1 10q-10 4-22 0z" fill="#fffbf0" opacity={0.55} />
);

export function Smoke({ rooms, ground }: View) {
  return rooms.map((room, i) => {
    const [x, y] = place(i, ground);
    return [0, 1].map((k) => (
      <Live key={`${room.key}${k}`} x={x + 18} y={y - 158} w={34} h={34} move="smoke" delay={i * 0.7 + k * 2}>
        <Puff />
      </Live>
    ));
  });
}

// ------------------------------------------------------------------ animals that move

export function Butterfly({ x, y, fill, delay = 0 }: { x: number; y: number; fill: string; delay?: number }) {
  return (
    <Live x={x} y={y} w={30} h={26} move="flit" delay={delay}>
      <path d="M15 14Q2-4 2 8T15 14Q4 26 8 24T15 14Q28-4 28 8T15 14Q26 26 22 24T15 14z" fill={fill} />
      <path d="M15 8v12" stroke="#13241b" strokeWidth={2.4} strokeLinecap="round" />
    </Live>
  );
}

export const Bird = ({ x, y, fill, delay = 0 }: At & { fill: string; delay?: number }) => (
  <Live x={x} y={y} w={46} h={44} move="hop" delay={delay}>
    <path d="M4 24q10-18 24-12q4-8 10-4l4 5l-7 2q0 16-16 17q-10 0-15-8z" fill={fill} />
    <circle cx={33} cy={13} r={2} fill="#13241b" />
    <path d="M20 32v8M25 32v8" stroke="#d98a3c" strokeWidth={2} />
  </Live>
);

export const Rooster = ({ x, y }: At) => (
  <Live x={x} y={y} w={58} h={60} move="hop">
    <path d="M20 34q-22 0-18-26q6 6 12 8q-4-8 0-14q10 6 14 22z" fill="#2f6a6c" />
    <path d="M14 30q8 6 16 2q2-18 12-22q8 2 6 14q0 24-18 26q-16 0-16-20z" fill="#c9572f" />
    <path d="M36 12q0-8 4-6q2-6 5-1q5-2 3 7z" fill="#e23b2e" />
    <path d="M48 14l9 4l-9 3z" fill="#f2be3a" />
    <path d="M46 21q5 2 2 8q-4-2-2-8z" fill="#e23b2e" />
    <circle cx={43} cy={16} r={2} fill="#13241b" />
    <path d="M27 49v9M34 48v10" stroke="#f2be3a" strokeWidth={2.6} strokeLinecap="round" />
  </Live>
);

export const Squirrel = ({ x, y }: At) => (
  <Live x={x} y={y} w={62} h={58} move="hop" delay={2.4}>
    <path d="M14 54q-18-30 2-44q16-8 16 8q0 8-8 8q6 12 4 28z" fill="#a8552c" />
    <path d="M22 54q-2-24 14-26q0-12 10-12t11 11q0 7-8 9q4 8 0 18z" fill="#c9733c" />
    <circle cx={49} cy={25} r={2} fill="#13241b" />
  </Live>
);

export const Fireflies = ({ ground, n }: { ground: number; n: number }) =>
  Array.from({ length: n }, (_, k) => (
    <Live key={k} x={-60 + ((k * 173) % 500)} y={ground + 60 - ((k * 211) % 900)} w={22} h={22} move="firefly" delay={k * 0.9}>
      <circle cx={11} cy={11} r={10} fill="#ffe98a" opacity={0.3} />
      <circle cx={11} cy={11} r={4} fill="#fff3b0" />
    </Live>
  ));

/** An owl at home in the trunk. */
export const Owl = ({ ground: g }: { ground: number }) => (
  <g transform="translate(14 -118)">
    <path d={`M172 ${g - 66}q0-40 25-40t25 40q0 30-25 30t-25-30z`} fill="#1c1220" />
    <path d={`M166 ${g - 66}q0-48 31-48t31 48q0 38-31 38t-31-38z`} stroke="var(--wood-lit)" strokeWidth={6} fill="none" />
    <path d={`M183 ${g - 42}v-30q0-16 14-16t14 16v30q-14 10-28 0z`} fill="#b98a5a" />
    <path d={`M191 ${g - 72}a6.5 6.5 0 1 0 .1 0M203 ${g - 72}a6.5 6.5 0 1 0 .1 0`} fill="#fff3b0" />
    <path d={`M191 ${g - 68}a2.6 2.6 0 1 0 .1 0M203 ${g - 68}a2.6 2.6 0 1 0 .1 0`} fill="#13241b" />
    <path d={`M194 ${g - 60}h6l-3 6z`} fill="#f2be3a" />
  </g>
);

// ------------------------------------------------------------------ at the foot of the tree

/** The path to the ladder, and what grows beside it. */
export const Path = ({ ground: g }: { ground: number }) => (
  <>
    <path d={`M172 ${g + 18}Q186 ${g + 74} 206 ${g + 116}T236 ${g + 900}H400Q384 ${g + 176} 302 ${g + 112}T224 ${g + 18}Z`} fill="var(--trail)" />
    {[-150, -70, -14, 30, 98, 160, 352, 392, 440, 560].map((x, k) => (
      <g key={x}>
        <Grass x={x} y={g + 130 + (k % 3) * 24} fill="var(--leaf-lit)" />
        <Flower x={x + 14} y={g + 136 + ((k + 1) % 3) * 24} h={22 + (k % 2) * 8} fill={["#e9a0a0", "#fffaf0", "#d4573f"][k % 3]} />
      </g>
    ))}
  </>
);

export function Fence({ ground }: { ground: number }) {
  const posts = [-330, -300, -270, -240, -210, -180, -150, -120, -90, 486, 516, 546, 576, 606, 636, 666];
  return (
    <>
      <path d={`M-340 ${ground + 4}h264M-340 ${ground + 18}h264M476 ${ground + 4}h204M476 ${ground + 18}h204`} stroke="#f3e6d2" strokeWidth={6} />
      {posts.map((x) => (
        <Paper key={x} d={`M${x - 5} ${ground + 30}v-38l5-7l5 7v38z`} fill="#fffaf0" />
      ))}
    </>
  );
}

export const LetterBox = ({ x, y }: At) => (
  <>
    <Board x={x + 14} y={y - 46} w={7} h={46} fill="#8a5a3a" />
    <Paper d={`M${x} ${y - 44}v-16q0-12 12-12h16q8 0 8 12v16z`} fill="#d4573f" />
    <path d={`M${x + 36} ${y - 66}v-14h12v8h-12`} fill="#f2be3a" />
  </>
);

/** Breakfast on a tree stump. */
export const Breakfast = ({ x, y }: At) => (
  <>
    <Board x={x - 66} y={y - 14} w={28} h={18} fill="#8a5a3a" r={5} />
    <Board x={x + 38} y={y - 12} w={28} h={18} fill="#8a5a3a" r={5} />
    <Paper d={`M${x - 24} ${y + 6}l3-32h42l3 32z`} fill="#7a4d31" />
    <Board x={x - 34} y={y - 34} w={68} h={10} fill="#e9c48c" r={5} />
    <path d={`M${x - 24} ${y - 34}q0-12 13-12t13 12z`} fill="#d98a3c" />
    <path d={`M${x + 8} ${y - 48}h16v10q0 5-5 5h-6q-5 0-5-5zM${x + 24} ${y - 46}q7 0 6 5t-7 4`} fill="#fffaf0" stroke="#fffaf0" strokeWidth={1.5} />
  </>
);

export const Picnic = ({ x, y }: At) => (
  <>
    <Paper d={`M${x - 46} ${y - 22}h92l20 30h-132z`} fill="#fffaf0" />
    <path d={`M${x - 34} ${y - 22}h16l-6 30h-22zM${x - 4} ${y - 22}h16l4 30h-22zM${x + 28} ${y - 22}h16l18 30h-22z`} fill="#d4573f" opacity={0.85} />
    <path d={`M${x - 20} ${y - 28}q2-22 20-22t20 22`} stroke="#8a5a3a" strokeWidth={4} fill="none" />
    <Paper d={`M${x - 26} ${y - 30}h52l-5 26h-42z`} fill="#c98a4c" />
    <path d={`M${x - 24} ${y - 20}h48M${x - 22} ${y - 11}h44`} stroke="#8a5a3a" strokeWidth={2} />
    <circle cx={x + 42} cy={y - 10} r={7} fill="#d4573f" />
    <path d={`M${x + 42} ${y - 16}q2-6 7-6`} stroke="#3e7a5c" strokeWidth={2.5} fill="none" />
  </>
);

/** Logs to sit on, around a fire. */
export const Campfire = ({ x, y }: At) => (
  <>
    <circle cx={x} cy={y - 24} r={150} fill="url(#house-glow)" opacity={0.7} />
    <Board x={x - 92} y={y - 8} w={48} h={14} fill="#8a5a3a" r={7} />
    <Board x={x + 40} y={y - 6} w={44} h={14} fill="#8a5a3a" r={7} />
    <Paper d={`M${x - 40} ${y + 2}l70-14l4 10l-70 14zM${x + 40} ${y + 4}l-70-16l-4 10l70 16z`} fill="#6b452b" />
  </>
);

export const Flame = ({ x, y }: At) => (
  <Live x={x - 32} y={y - 78} w={64} h={76} move="flame">
    <path d="M32 2q26 30 22 52q-4 20-22 20T10 54Q8 36 22 24q2 10 8 10q6-14 2-32z" fill="#f0803c" />
    <path d="M33 32q14 16 10 30q-4 10-11 10t-11-10q-2-12 12-30z" fill="#ffd36a" />
  </Live>
);

export const Tent = ({ x, y }: At) => (
  <>
    <circle cx={x} cy={y - 24} r={130} fill="url(#house-glow)" opacity={0.6} />
    <Paper d={`M${x - 66} ${y}L${x - 4} ${y - 84}L${x + 4} ${y - 84}L${x + 66} ${y}Z`} fill="#e07f4c" />
    <path d={`M${x - 66} ${y}L${x - 4} ${y - 84}L${x - 26} ${y}ZM${x + 66} ${y}L${x + 4} ${y - 84}L${x + 26} ${y}Z`} fill="#c9623a" />
    <path d={`M${x - 24} ${y}L${x} ${y - 66}L${x + 24} ${y}Z`} fill="#ffdf8a" />
    <path d={`M${x - 24} ${y}L${x} ${y - 66}q-2 40-13 66zM${x + 24} ${y}L${x} ${y - 66}q2 40 13 66z`} fill="#f2a05e" />
  </>
);

export const LampPost = ({ x, y }: At) => (
  <>
    <Glow x={x} y={y - 40} r={46} />
    <Board x={x - 3} y={y - 36} w={6} h={42} fill="#4a3226" />
    <Board x={x - 10} y={y - 58} w={20} h={24} fill="#ffcf73" r={4} />
    <path d={`M${x - 13} ${y - 58}l13-10l13 10z`} fill="#4a3226" />
  </>
);

export const Mushroom = ({ x, y, s, fill = "#d4573f" }: { x: number; y: number; s: number; fill?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-5 0q2-10 0-18h10q-2 8 0 18z" fill="#f7ecd8" />
    <path d="M-18-16q2-18 18-18t18 18q-18 6-36 0z" fill={fill} />
    <path d="M-9-22a3 3 0 1 0 .1 0M3-27a3 3 0 1 0 .1 0M10-19a2.4 2.4 0 1 0 .1 0" fill="#fffaf0" />
  </g>
);

// ------------------------------------------------------------------ the houses, alive

const PANE = { w: 48, h: 31 };
const MOVES = ["peek", "dance", "stroll"];

/** The month's souvenir behind the window, and the curtains. */
function Pane({ room, x, y, i }: At & { room: Room; i: number }) {
  const thing = inWindow(room);
  const shape = thing && shapeOf(thing.picture);
  const scale = shape ? Math.min(38 / shape[0], 28 / shape[1]) : 0;
  const unit = (n: number) => `calc(var(--u) * ${n})`;
  return (
    <div className="pane" style={{ left: unit(x - 45), top: unit(y - 59), width: unit(PANE.w), height: unit(PANE.h) }}>
      {thing && shape && (
        <Live
          x={(PANE.w - shape[0] * scale) / 2}
          y={PANE.h - shape[1] * scale}
          w={shape[0] * scale}
          h={shape[1] * scale}
          move={MOVES[i % 3]}
          delay={2 + i * 2.3}
        >
          <image href={`/souvenirs/${thing.picture}.svg`} width={shape[0] * scale} height={shape[1] * scale} />
        </Live>
      )}
      <svg viewBox={`0 0 ${PANE.w} ${PANE.h}`} className="absolute inset-0 size-full">
        <path d="M0 0h15q-2 16-15 22zM48 0h-15q2 16 15 22z" fill="#fffaf0" opacity={0.85} />
      </svg>
    </div>
  );
}

const Tail = ({ fill }: { fill: string }) => (
  <path d="M8 2q8 10 2 19t4 13" stroke={fill} strokeWidth={5.5} strokeLinecap="round" fill="none" />
);

/** What turns, waves or sleeps on each shape of roof. */
function OnRoof({ x, y, i }: At & { i: number }) {
  const shape = i % 4;
  if (shape === 1) {
    const fur = i % 8 === 1 ? "#5b4a4a" : "#d98a3c";
    return (
      <>
        <Live x={x - 46} y={y - 148} w={52} h={30} move="still">
          <path d="M6 27q-4-17 14-18q10-1 16 4q-1-9 2-11l5 5h4l4-4q3 8 0 14q4 10-8 10z" fill={fur} />
          <path d="M40 14q2 2 4 0M47 14q2 2 4 0" stroke="#1d1509" strokeWidth={1.4} fill="none" strokeLinecap="round" />
        </Live>
        <Live x={x - 50} y={y - 126} w={18} h={36} move="tail" delay={i}>
          <Tail fill={fur} />
        </Live>
      </>
    );
  }
  if (shape === 2) {
    return (
      <>
        <Live x={x - 2} y={y - 186} w={4} h={42} move="still">
          <path d="M2 0v42" stroke="var(--wood-lit)" strokeWidth={4} />
        </Live>
        <Live x={x + 1} y={y - 185} w={34} h={20} move="wave" delay={i}>
          <path d="M0 0q9 5 17 1t17 1l-8 8l8 9q-9 3-17 0t-17 1z" fill="#f2be3a" />
        </Live>
      </>
    );
  }
  if (shape === 3) {
    return (
      <>
        <Live x={x - 2} y={y - 158} w={4} h={38} move="still">
          <path d="M2 0v38" stroke="var(--wood-lit)" strokeWidth={4} />
        </Live>
        <Live x={x - 19} y={y - 177} w={38} h={38} move="spin" secs={5}>
          {["#d4573f", "#f2be3a", "#5f8ca0", "#fffaf0"].map((fill, k) => (
            <path key={fill} d="M19 19q-2-16 12-17q3 11-12 17z" fill={fill} transform={`rotate(${k * 90} 19 19)`} />
          ))}
          <circle cx={19} cy={19} r={3} fill="#54351f" />
        </Live>
      </>
    );
  }
  return (
    <>
      <Live x={x - 2} y={y - 150} w={4} h={28} move="still">
        <path d="M2 0v28" stroke="#2b2320" strokeWidth={3} />
      </Live>
      <Live x={x - 21} y={y - 166} w={42} h={24} move="vane" delay={i * 2}>
        <path d="M2 17h30v-5l9 7l-9 7v-5h-30zM2 12l7 7l-7 7z" fill="#2b2320" />
        <path d="M12 17q-4-10-10-11q8-5 13 3q4-9 9-7l5 4l-5 1q0 9-6 10z" fill="#2b2320" />
      </Live>
    </>
  );
}

/** Everything that moves in and on the houses. `free` leaves the first roof to someone else. */
export const HouseLife = ({ rooms, ground, free = false }: View & { free?: boolean }) =>
  rooms.map((room, i) => {
    const [x, y] = place(i, ground);
    return (
      <div key={room.key}>
        <Pane room={room} x={x} y={y} i={i} />
        {!(free && i === 0) && <OnRoof x={x} y={y} i={i} />}
      </div>
    );
  });

// ------------------------------------------------------------------ far away

const MILL = { x: -118, y: 128 };

const Cottage = ({ x, y, s }: At & { s: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <Board x={16} y={-58} w={9} h={22} fill="var(--wood-dark)" />
    <Board x={-28} y={-30} w={56} h={32} fill="#f0d9b5" />
    <Paper d="M-36-28L0-58L36-28z" fill="var(--roof-1)" />
    <path d="M-18-21h13v12h-13zM6-21h13v12h-13z" fill="#ffd36a" />
  </g>
);

/** Neighbors across the fields: a windmill and a few lit houses. */
export const Village = ({ ground: g }: { ground: number }) => (
  <>
    <Cottage x={-204} y={g - 34} s={0.9} />
    <Cottage x={-30} y={g - 24} s={0.62} />
    <Cottage x={470} y={g - 30} s={0.95} />
    <Cottage x={566} y={g - 42} s={0.7} />
    <Paper d={`M${MILL.x - 22} ${g - 20}l8-104h28l8 104z`} fill="#f3e2c4" />
    <Paper d={`M${MILL.x - 18} ${g - 122}q18-30 36 0z`} fill="var(--roof-2)" />
    <path d={`M${MILL.x - 6} ${g - 84}h12v14h-12z`} fill="#ffd36a" />
  </>
);

export const VillageLive = ({ ground: g }: { ground: number }) => (
  <>
    <Live x={MILL.x - 62} y={g - MILL.y - 62} w={124} h={124} move="spin" secs={18}>
      {[0, 90, 180, 270].map((turn) => (
        <g key={turn} transform={`rotate(${turn + 20} 62 62)`}>
          <path d="M62 62V4" stroke="#5c3a29" strokeWidth={4} />
          <path d="M64 8h15v38h-15z" fill="#fffaf0" opacity={0.92} />
          <path d="M64 20h15M64 33h15" stroke="#5c3a29" strokeWidth={1.6} />
        </g>
      ))}
      <circle cx={62} cy={62} r={5} fill="#5c3a29" />
    </Live>
    {[[-186, -98, 0], [488, -98, 2]].map(([x, y, delay]) => (
      <Live key={x} x={x} y={g + y} w={30} h={30} move="smoke" delay={delay}>
        <Puff />
      </Live>
    ))}
  </>
);
