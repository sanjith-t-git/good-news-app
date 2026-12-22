import type { ReactNode } from "react";
import type { TimeOfDay } from "@/lib/house";
import { Cumulus, Glow, Hill, Stars, Streak } from "./paper";
import {
  Beam, Bird, BirdHouse, Breakfast, Butterfly, Campfire, Fence, Fireflies, Flame, Garlands, Hammock, Hills, HouseLife, Jar, LampPost,
  Lantern, LetterBox, Live, Mushroom, Neighbors, Owl, Path, Picnic, Plants, Puff, ReadingCorner, Rooster, Smoke, Squirrel, Swing,
  Telescope, Tent, Trunk, Village, VillageLive, Washing, beside, place, type View,
} from "./parts";

// How the tree looks at each time of the day. The houses, the ladders and the camera are the same.
// The colors of each are in globals.css.

type Look = {
  name: string;
  /** What is in the sky and stands still. */
  Sky: (view: View) => ReactNode;
  /** What moves in the sky, behind the tree. Moving parts are small pictures of their own, which a
   * phone moves without drawing everything again. */
  SkyLive: (view: View) => ReactNode;
  /** Behind the houses. */
  Back: (view: View) => ReactNode;
  /** In front of them. */
  Front: (view: View) => ReactNode;
  /** What moves in front of everything. */
  Live: (view: View) => ReactNode;
};

/** The light of the windows on the leaves around them. */
const WindowLight = ({ rooms, ground, opacity }: View & { opacity: number }) =>
  rooms.map((room, i) => {
    const [x, y] = place(i, ground);
    return <circle key={room.key} cx={x} cy={y - 40} r={150} fill="url(#house-glow)" opacity={opacity} />;
  });

// ------------------------------------------------------------------ morning

const Balloon = ({ colors: [a, b] }: { colors: [string, string] }) => (
  <>
    <path d="M30 74l8 22h14l8-22" stroke="#7a4d31" strokeWidth={2} fill="none" />
    <path d="M45 2q40 0 40 38q0 20-28 38h-24q-28-18-28-38q0-38 40-38z" fill={a} />
    <path d="M45 2q16 8 16 38q0 22-9 38h-14q-9-16-9-38q0-30 16-38z" fill={b} />
    <path d="M36 96h18v13q0 3-3 3h-12q-3 0-3-3z" fill="#a8683c" />
  </>
);

const Flock = ({ color = "#5b4a6e" }: { color?: string }) => (
  <path
    d="M4 20q8-9 14 0q6-9 14 0M36 8q7-8 12 0q5-8 12 0M62 26q7-8 12 0q5-8 12 0M92 12q6-7 10 0q4-7 10 0"
    stroke={color}
    strokeWidth={3}
    strokeLinecap="round"
    fill="none"
  />
);

/** Birds that cross the whole sky, each group at its own height and pace. */
const Flocks = ({ ground: g, color, at }: { ground: number; color?: string; at: [up: number, secs: number][] }) =>
  at.map(
    ([up, secs], i) =>
      up < g && (
        <Live key={up} x={140} y={g - up} w={116} h={34} move={i % 2 ? "fly-back" : "fly"} secs={secs} delay={secs * (0.3 + i * 0.27)}>
          <Flock color={color} />
        </Live>
      ),
  );

/** Clouds on both sides of the tree, all the way up. */
const Clouds = ({ ground: g, at }: { ground: number; at: [x: number, up: number, s: number][] }) =>
  at.map(
    ([x, up, s], i) =>
      up < g && (
        <Live key={up} x={x} y={g - up} w={200 * s} h={96 * s} move="drift" delay={i * 5}>
          <Cumulus x={92 * s} y={72 * s} s={s} />
        </Live>
      ),
  );

const Mist = ({ opacity }: { opacity: number }) => (
  <path d="M0 46q60-30 130-18q60-32 140-10q80-24 140 8q60-6 90 22q-120 22-250 14q-130 12-250-16z" fill="#ffe9cf" opacity={opacity} />
);

const PETAL = "#f7b7c6";
const SUN = [338, 128]; // across the picture, and above the ground: half over the hills

const morning: Look = {
  name: "Morning",
  Sky: ({ ground: g }) => {
    const [x, y] = [SUN[0], g - SUN[1]];
    const ray = (deg: number) => {
      const at = (d: number) =>
        `${(x + Math.cos((d * Math.PI) / 180) * 2600).toFixed(0)} ${(y + Math.sin((d * Math.PI) / 180) * 2600).toFixed(0)}`;
      return `M${x} ${y}L${at(deg - 4.5)}L${at(deg + 4.5)}Z`;
    };
    return (
      <>
        <Stars ground={g} n={50} low={900} />
        <circle cx={x} cy={y} r={560} fill="url(#house-glow)" opacity={0.5} />
        <path d={[186, 204, 222, 240, 258, 276, 294, 312, 330, 348].map(ray).join("")} fill="#fff0b8" opacity={0.26} />
        {([[60, 300, 1.2], [400, 345, 1.3], [-90, 400, 1.4], [350, 455, 1.2], [30, 540, 1.2], [400, 660, 1.3], [-60, 780, 1.4], [330, 960, 1.4]] as const).map(
          ([cx, up, s]) => (
            <Streak key={up} x={cx} y={g - up} s={s} fill={up < 420 ? "#ffe6a6" : up < 700 ? "#ffb59c" : "#e8b4d2"} opacity={0.8} />
          ),
        )}
      </>
    );
  },
  SkyLive: ({ ground: g, rooms }) => (
    <>
      <Live x={SUN[0] - 150} y={g - SUN[1] - 150} w={300} h={300} move="rise">
        <circle cx={150} cy={150} r={118} fill="#ffd27a" opacity={0.45} />
        <circle cx={150} cy={150} r={97} fill="#ffc04a" opacity={0.85} />
        <circle cx={150} cy={150} r={78} fill="#fff8cf" />
      </Live>
      {rooms.map((room, i) =>
        i % 3 === 1 ? (
          <Live key={room.key} x={beside(i, g).x - (i % 2 ? 70 : 10)} y={beside(i, g).y - 130} w={90} h={114} move="bob" delay={i * 2}>
            <Balloon colors={[["#e2725b", "#ffd9a0"], ["#5f8ca0", "#fff1dc"], ["#f2be3a", "#fff6dc"]][i % 3] as [string, string]} />
          </Live>
        ) : null,
      )}
      {([[-196, 560, 1.1, 0], [492, 800, 1, 2], [-150, 1130, 0.8, 1], [470, 1330, 0.7, 0]] as const).map(
        ([x, up, s, k], i) =>
          up < g && (
            <Live key={up} x={x} y={g - up} w={90 * s} h={114 * s} move="bob" delay={i * 3} secs={9 + i}>
              <g transform={`scale(${s})`}>
                <Balloon colors={([["#e2725b", "#ffe3b0"], ["#7a6bb0", "#ffd2dc"], ["#f2be3a", "#fff6dc"]] as [string, string][])[k]} />
              </g>
            </Live>
          ),
      )}
      <Flocks ground={g} at={[[470, 52], [700, 64], [980, 46], [1240, 70]]} />
    </>
  ),
  Back: (view) => (
    <>
      <Hills ground={view.ground} low />
      <Village ground={view.ground} />
      <Trunk {...view} petals={PETAL} beams={false} />
      {/* The sun shines on the trunk and through the leaves. */}
      <circle cx={SUN[0]} cy={view.ground - SUN[1]} r={300} fill="url(#house-glow)" opacity={0.4} />
      {view.rooms.map((room, i) => {
        if (i === 0 || i % 3 === 1) return null; // the sun comes up here, and balloons come by
        const at = beside(i, view.ground);
        return (
          <g key={room.key}>
            <Beam i={i} ground={view.ground} />
            {i % 6 === 2 && <Plants {...at} />}
            {i % 6 === 5 && <BirdHouse {...at} />}
          </g>
        );
      })}
    </>
  ),
  Front: (view) => (
    <>
      <Hill y={view.ground + 12} rise={16} fill="var(--woods-3)" flip />
      <Path ground={view.ground} />
      <Fence ground={view.ground} />
      <LetterBox x={-22} y={view.ground + 52} />
      <Breakfast x={66} y={view.ground + 96} />
      <Neighbors {...view} />
    </>
  ),
  Live: (view) => {
    const { rooms, ground: g } = view;
    return (
      <>
        <VillageLive ground={g} />
        <Smoke {...view} />
        {rooms.map(
          (room, i) =>
            i > 0 &&
            i % 3 === 0 && (
              <Live key={room.key} x={beside(i, g).x - 66} y={beside(i, g).y - 100} w={132} h={84} move="sway" delay={i}>
                <Washing />
              </Live>
            ),
        )}
        <Live x={66} y={g + 24} w={34} h={34} move="smoke">
          <Puff />
        </Live>
        <Bird x={-28} y={g - 58} fill="#5f8ca0" />
        <HouseLife {...view} free />
        <Rooster x={place(0, g)[0] - 46} y={place(0, g)[1] - 166} />
        <Live x={-160} y={g - 24} w={500} h={70} move="drift">
          <Mist opacity={0.5} />
        </Live>
        <Live x={60} y={g - 96} w={500} h={70} move="drift" delay={9}>
          <Mist opacity={0.35} />
        </Live>
      </>
    );
  },
};

// ------------------------------------------------------------------ afternoon

const RAINBOW = ["#e2725b", "#f2a65a", "#f7d774", "#8fc98a", "#6fb3cf", "#9c8fc9"];

const KITE = 1; // the gap it flies in

const Kite = () => (
  <>
    <path d="M34 62q-18 26 4 44t-6 46" stroke="#fffaf0" strokeWidth={2} fill="none" />
    <path d="M24 92l14 6l-12 8zM46 120l-14 2l10 10z" fill="#f2be3a" />
    <path d="M34 2l28 26l-28 36l-28-36z" fill="#d4573f" />
    <path d="M34 2l28 26h-28zM34 64l-28-36h28z" fill="#f2be3a" />
  </>
);

/** A small plane that pulls the good news along. */
const Plane = () => (
  <>
    <path d="M150 34q16-6 32-2" stroke="#fffaf0" strokeWidth={2} fill="none" />
    <path d="M4 22q36-8 73 0t73 0v26q-36 8-73 0t-73 0l10-13z" fill="#fffaf0" />
    <text x={80} y={41} fontSize={17} fontWeight={700} textAnchor="middle" fill="#14566d">Good news!</text>
    <path d="M182 30l-6-18h10l12 12q30-8 50 2q10 6 4 12q-10 8-44 7q-20-2-26-15z" fill="#d4573f" />
    <path d="M204 34h30l-8 9h-28z" fill="#f2be3a" />
    <path d="M216 22q4-10 14-8l6 9z" fill="#cdeef5" />
    <path d="M255 14q5 18 0 36" stroke="#fffaf0" strokeWidth={4} strokeLinecap="round" opacity={0.75} fill="none" />
  </>
);

const afternoon: Look = {
  name: "Afternoon",
  Sky: ({ ground: g }) => (
    <>
      <circle cx={36} cy={g - 500} r={230} fill="url(#house-glow)" opacity={0.85} />
      <circle cx={36} cy={g - 500} r={46} fill="#fff6cf" />
      <g fill="none" strokeWidth={15} opacity={0.5}>
        {RAINBOW.map((color, k) => (
          <circle key={color} cx={300} cy={g - 60} r={520 - k * 15} stroke={color} />
        ))}
      </g>
    </>
  ),
  SkyLive: ({ ground: g, rooms }) => (
    <>
      <Clouds
        ground={g}
        at={[[260, 330, 1.5], [-210, 470, 1.4], [-50, 620, 1.2], [440, 600, 1.3], [300, 780, 1.1], [-220, 860, 1.5], [430, 1010, 1.5], [-40, 1120, 1.2], [-200, 1290, 1.2], [360, 1400, 1.3]]}
      />
      <Flocks ground={g} color="#2f5f78" at={[[430, 58], [900, 50], [1180, 66]]} />
      <Live x={60} y={g - 700} w={270} h={62} move="fly" secs={48} delay={20}>
        <Plane />
      </Live>
      <Live x={486} y={g - 330} w={68} h={156} move="bob" delay={5}>
        <Kite />
      </Live>
      {rooms.length > 1 && (
        <Live x={26} y={g - 404} w={68} h={156} move="bob" delay={3}>
          <Kite />
        </Live>
      )}
    </>
  ),
  Back: (view) => (
    <>
      <Hills ground={view.ground} />
      <Village ground={view.ground} />
      <Trunk {...view} beams={false} />
      <Garlands {...view} flags />
      {view.rooms.map((room, i) =>
        i % 3 === 2 ? (
          <ReadingCorner key={room.key} i={i} ground={view.ground} />
        ) : (
          i !== KITE && <Beam key={room.key} i={i} ground={view.ground} />
        ),
      )}
    </>
  ),
  Front: (view) => (
    <>
      <Hill y={view.ground + 12} rise={16} fill="var(--woods-3)" flip />
      <Path ground={view.ground} />
      <Fence ground={view.ground} />
      <image href="/souvenirs/bicycle.svg" x={-36} y={view.ground - 12} width={96} height={62} />
      <Picnic x={66} y={view.ground + 108} />
      {view.rooms.map((room, i) => i % 3 === 1 && i !== KITE && <Hammock key={room.key} {...beside(i, view.ground)} />)}
      <Neighbors {...view} />
    </>
  ),
  Live: (view) => {
    const { rooms, ground: g } = view;
    return (
      <>
        {rooms.map(
          (room, i) =>
            i % 3 === 0 && (
              <Live key={room.key} x={beside(i, g).x - 66} y={beside(i, g).y - 100} w={132} h={84} move="sway" delay={i}>
                <Swing />
              </Live>
            ),
        )}
        <Squirrel x={226} y={g - 8} />
        <Butterfly x={-20} y={g - 10} fill="#f2be3a" />
        <Butterfly x={330} y={g - 40} fill="#fffaf0" delay={3} />
        <Butterfly x={300} y={g - 330} fill="#e9a0a0" delay={5} />
        <VillageLive ground={g} />
        <Smoke {...view} />
        <HouseLife {...view} />
      </>
    );
  },
};

// ------------------------------------------------------------------ evening

const Moon = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <>
    <circle cx={x} cy={y} r={r * 2.4} fill="url(#house-glow)" opacity={0.4} />
    <circle cx={x} cy={y} r={r} fill="#fbe7bd" />
    <path
      d={`M${x - r * 0.3} ${y - r * 0.3}a${r * 0.18} ${r * 0.18} 0 1 0 .1 0M${x + r * 0.3} ${y + r * 0.2}a${r * 0.13} ${r * 0.13} 0 1 0 .1 0M${x + r * 0.25} ${y - r * 0.5}a${r * 0.08} ${r * 0.08} 0 1 0 .1 0`}
      fill="#e8cf9b"
    />
  </>
);

/** Paper lanterns that people in the village let go. */
const SkyLanterns = ({ ground: g }: { ground: number }) =>
  ([[-170, 200, 1], [-90, 420, 0.7], [-200, 640, 0.8], [18, 520, 0.6], [350, 260, 0.75], [440, 120, 1], [520, 480, 0.8], [400, 700, 0.6], [560, 800, 0.9]] as const).map(([x, up, s], i) => (
    <Live key={x} x={x} y={g - up} w={44 * s} h={54 * s} move="float" secs={34 + (i % 4) * 5} delay={i * 7.3}>
      <g transform={`scale(${s})`}>
        <circle cx={22} cy={28} r={22} fill="#ffc46a" opacity={0.25} />
        <path d="M9 10q13-9 26 0l-4 31h-18z" fill="#ffb65e" />
        <path d="M15 9q7-4 14 0l-3 32h-8z" fill="#ffe09a" />
        <path d="M13 41h18v4h-18z" fill="#c9623a" />
      </g>
    </Live>
  ));

const evening: Look = {
  name: "Evening",
  Sky: ({ ground: g }) => (
    <>
      <Stars ground={g} n={130} low={380} />
      <circle cx={195} cy={g - 110} r={460} fill="url(#house-glow)" opacity={0.4} />
      {([[20, 330, 1.4], [400, 430, 1.2], [-60, 540, 1.3], [350, 640, 1.2], [30, 800, 1.1]] as const).map(([x, up, s]) => (
        <Streak key={up} x={x} y={g - up} s={s} fill={up < 500 ? "#ffb98a" : "#c9708a"} opacity={0.5} />
      ))}
      <Moon x={374} y={g - 472} r={44} />
    </>
  ),
  SkyLive: ({ ground: g }) => (
    <>
      {([[-150, 560, 1.4], [520, 760, 1.5], [-120, 980, 1.3], [500, 1180, 1.2]] as const).map(
        ([x, up, s], i) =>
          up < g && (
            <Live key={up} x={x - 100 * s} y={g - up} w={206 * s} h={26 * s} move="drift" delay={i * 8}>
              <Streak x={100 * s} y={10 * s} s={s} fill={up < 700 ? "#ffb08a" : "#b7638c"} opacity={0.6} />
            </Live>
          ),
      )}
      <SkyLanterns ground={g} />
      <Flocks ground={g} color="#3a2848" at={[[480, 54], [820, 62]]} />
    </>
  ),
  Back: (view) => (
    <>
      <Hills ground={view.ground} />
      <circle cx={195} cy={view.ground - 60} r={420} fill="url(#house-glow)" opacity={0.28} />
      <Village ground={view.ground} />
      <Trunk {...view} />
      <WindowLight {...view} opacity={0.42} />
      <Garlands {...view} />
    </>
  ),
  Front: (view) => (
    <>
      <Hill y={view.ground + 12} rise={16} fill="var(--woods-3)" flip />
      <Path ground={view.ground} />
      <Campfire x={66} y={view.ground + 100} />
      <LampPost x={150} y={view.ground + 34} />
      <LampPost x={262} y={view.ground + 34} />
      <Neighbors {...view} />
    </>
  ),
  Live: (view) => {
    const { rooms, ground: g } = view;
    return (
      <>
        <Flame x={66} y={g + 102} />
        <VillageLive ground={g} />
        <Smoke {...view} />
        <HouseLife {...view} />
        {rooms.map((room, i) => {
          const { x, y } = beside(i, g);
          return [0, 1].map((k) => (
            <Live key={`${room.key}${k}`} x={x - 46 + k * 48} y={y - 96 + k * 14} w={40} h={58} move="sway" delay={i + k * 1.4}>
              <Lantern />
            </Live>
          ));
        })}
        <Fireflies ground={g} n={14} />
      </>
    );
  },
};

// ------------------------------------------------------------------ night

/** One curtain of northern lights. */
const Aurora = ({ id, color }: { id: string; color: string }) => (
  <>
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={color} stopOpacity="0" />
        <stop offset="0.7" stopColor={color} stopOpacity="0.75" />
        <stop offset="1" stopColor={color} stopOpacity="0" />
      </linearGradient>
      {/* Both ends fade, or the curtain would end in a straight edge. */}
      <linearGradient id={`${id}-ends`}>
        <stop offset="0" stopColor="#000" />
        <stop offset="0.3" stopColor="#fff" />
        <stop offset="0.5" stopColor="#999" />
        <stop offset="0.7" stopColor="#fff" />
        <stop offset="1" stopColor="#000" />
      </linearGradient>
      <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width="520" height="280">
        <rect width="520" height="280" fill={`url(#${id}-ends)`} />
      </mask>
    </defs>
    <path d="M0 60Q80 0 170 50T340 40T520 70V260Q430 210 340 250T170 240T0 270Z" fill={`url(#${id})`} mask={`url(#${id}-mask)`} />
  </>
);

const TWINKLES = [
  [-180, 420], [-96, 520], [520, 470], [-210, 760], [440, 610], [560, 700], [-120, 870], [400, 890],
  [-60, 1010], [540, 980], [-200, 1090], [350, 1120], [-30, 1280], [460, 1390], [-150, 1440], [580, 1230],
];

const Rocket = () => (
  <g transform="rotate(8 45 30)">
    <path d="M24 22L2 16q8 14 0 28l22-6z" fill="#f0803c" />
    <path d="M22 25l-14 5l14 5z" fill="#ffe09a" />
    <path d="M30 18l-8-12h16l12 12zM30 42l-8 12h16l12-12z" fill="#d4573f" />
    <path d="M22 16h34q22 4 32 14q-10 10-32 14h-34z" fill="#eef4ff" />
    <path d="M66 19q14 4 22 11q-8 7-22 11q6-11 0-22z" fill="#d4573f" />
    <circle cx={50} cy={30} r={7} fill="#78d8c4" />
  </g>
);

const night: Look = {
  name: "Night",
  Sky: ({ ground: g }) => (
    <>
      <path d={`M-700 ${g - 180}L4700 ${g - 4080}V${g - 3640}L-700 ${g + 20}Z`} fill="#8fa6e0" opacity={0.1} />
      <path d={`M-700 ${g - 130}L4700 ${g - 3970}V${g - 3730}L-700 ${g - 40}Z`} fill="#cfd6ff" opacity={0.1} />
      <Stars ground={g} n={240} low={230} />
      <circle cx={392} cy={g - 530} r={110} fill="url(#house-glow)" opacity={0.35} />
      <path d={`M384 ${g - 572}a44 44 0 1 0 28 62a36 36 0 1 1-28-62z`} fill="#fdf0cb" />
    </>
  ),
  SkyLive: ({ ground: g }) => (
    <>
      <Live x={-90} y={g - 520} w={520} h={280} move="aurora">
        <Aurora id="aurora-a" color="#5fe0b0" />
      </Live>
      <Live x={-40} y={g - 840} w={520} h={280} move="aurora" delay={6}>
        <Aurora id="aurora-b" color="#7f8ee8" />
      </Live>
      {g > 1240 && (
        <Live x={-80} y={g - 1180} w={520} h={280} move="aurora" delay={11}>
          <Aurora id="aurora-c" color="#5fe0b0" />
        </Live>
      )}
      {([[250, 720, 2, 11], [-130, 1180, 6, 15], [470, 1260, 9, 13], [-170, 640, 12, 17]] as const).map(
        ([x, up, delay, secs]) =>
          up < g && (
            <Live key={up} x={x} y={g - up} w={120} h={60} move="shoot" delay={delay} secs={secs}>
              <path d="M118 2L14 52" stroke="#fff6dc" strokeWidth={2} opacity={0.5} />
              <path d="M60 30L12 53" stroke="#fffbe8" strokeWidth={3.5} strokeLinecap="round" />
            </Live>
          ),
      )}
      {TWINKLES.map(
        ([x, up], i) =>
          up < g && (
            <Live key={up} x={x} y={g - up} w={22} h={22} move="twinkle" delay={i * 0.83} secs={2.4 + (i % 5) * 0.7}>
              <path d="M11 0q1 10 11 11q-10 1-11 11q-1-10-11-11q10-1 11-11z" fill="#fff6d8" />
            </Live>
          ),
      )}
      <Live x={150} y={g - 900} w={90} h={60} move="fly" secs={58} delay={25}>
        <Rocket />
      </Live>
      <Live x={150} y={g - 600} w={84} h={40} move="fly-back" secs={44} delay={12}>
        <path d="M2 14q18-16 36 4q4-5 8 0q18-20 36-4q-18-4-28 12q-8 8-12 8t-12-8q-10-16-28-12z" fill="#0c1533" />
      </Live>
    </>
  ),
  Back: (view) => (
    <>
      <Hills ground={view.ground} />
      <Village ground={view.ground} />
      <Trunk {...view} />
      <WindowLight {...view} opacity={0.5} />
      <Owl ground={view.ground} />
      {view.rooms.map((room, i) => i % 3 === 2 && <Telescope key={room.key} i={i} ground={view.ground} />)}
    </>
  ),
  Front: (view) => {
    const { ground: g } = view;
    return (
      <>
        <Hill y={g + 12} rise={16} fill="var(--woods-3)" flip />
        <Path ground={g} />
        <Tent x={62} y={g + 92} />
        {([[338, 100, 1], [362, 106, 0.7], [-24, 96, 0.9], [276, 40, 0.8]] as const).map(([x, down, s]) => (
          <g key={x}>
            <Glow x={x} y={g + down - 20 * s} r={44 * s} />
            <Mushroom x={x} y={g + down} s={s} fill="#59c9c0" />
          </g>
        ))}
        <Neighbors {...view} />
      </>
    );
  },
  Live: (view) => {
    const { rooms, ground: g } = view;
    return (
      <>
        {rooms.map((room, i) => {
          const { x, y } = beside(i, g);
          if (i % 3 === 2) return null;
          return [0, 1, 2].map((k) => (
            <Live key={`${room.key}${k}`} x={x - 58 + k * 38} y={y - 98 + (k % 2) * 12} w={40} h={58} move="sway" delay={i + k * 1.2}>
              <Jar />
            </Live>
          ));
        })}
        <VillageLive ground={g} />
        <Smoke {...view} />
        <HouseLife {...view} />
        <Fireflies ground={g} n={18} />
      </>
    );
  },
};

export const LOOKS: Record<TimeOfDay, Look> = { morning, afternoon, evening, night };
