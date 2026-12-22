import { memo, type CSSProperties, type ReactNode } from "react";
import { monthsUntil, type Room } from "@/lib/house";
import { Art } from "../art";
import { Cabin } from "../house/cabin";
import { Bush, Ladder, Paper, Pine } from "../house/paper";
import { heightOf, place, Trunk } from "../house/parts";
import { Icon } from "../icons";
import { SmallEnvelope } from "../jar/envelope";
import { InkStamp } from "../passport/ink-stamp";
import { Land } from "../passport/land";
import { PadRings } from "../passport/pad-rings";

// The four stops of the tour, side by side in one forest. Each is drawn in a box of 390 by 440, and
// moves only while it is the one on screen (`data-on` in globals.css).

/** A story is followed, and goes on until it is finished. */
export function FollowScene() {
  return (
    <div className="tour-card">
      <Art name="bearcub" className="h-[calc(150*var(--u))]" eager />
      <div className="flex flex-col gap-[calc(11*var(--u))] p-[calc(15*var(--u))]">
        <p className="text-[calc(20*var(--u))] leading-[1.2] font-bold">Lost bear cub is safe and growing</p>
        <div className="tour-track">
          <span />
          <i />
          <span />
          <i />
          <span />
        </div>
        <div className="flex justify-between text-[calc(12.5*var(--u))] text-muted">
          <span>Started</span>
          <span>Developing</span>
          <span>Resolved</span>
        </div>
        <span className="tour-follow">
          <span>Follow</span>
          <span>
            <Icon name="check" size={18} weight={2.4} /> Following
          </span>
        </span>
      </div>
    </div>
  );
}

const MONTHS = 5;
const GROUND = heightOf(MONTHS) - 210;
const [HOME_X, HOME_Y] = place(MONTHS - 1, GROUND); // this month's doorstep
// The whole tree stands on the hill, and close up this month's doorstep is in the middle of the stop.
const HILL = 432;
const FAR = { size: 0.4, x: 195 - 195 * 0.4, y: HILL - GROUND * 0.4 };
const NEAR = { size: 1.62, x: 182 - HOME_X * 1.62, y: 338 - HOME_Y * 1.62 };
const CLOSER = NEAR.size / FAR.size;

const BigTree = memo(function BigTree({ month, view }: { month: string; view: typeof FAR }) {
  const rooms: Room[] = monthsUntil(month, MONTHS).map((key) => ({ key, weeks: [] }));
  return (
    <g transform={`translate(${view.x} ${view.y}) scale(${view.size})`}>
      <Trunk rooms={rooms} height={heightOf(MONTHS)} ground={GROUND} beams={false} />
      {rooms.map((room, i) => {
        const [x, y] = place(i, GROUND);
        const [belowX, belowY] = place(i - 1, GROUND);
        const side = i % 2 ? 1 : -1;
        return i ? (
          <Ladder key={room.key} from={[belowX + 62 * side, belowY - 60]} to={[x - 62 * side, y + 10]} />
        ) : (
          <Ladder key={room.key} from={[186, GROUND + 8]} to={[x + 50, y + 10]} />
        );
      })}
      {rooms.map((room, i) => {
        const [x, y] = place(i, GROUND);
        return <Cabin key={room.key} room={room} x={x} y={y} i={i} />;
      })}
    </g>
  );
});

/** The whole treehouse, and then closer to this month's house, where the souvenir lands on the porch.
 * Like the treehouse itself it is drawn once for each distance, and both drawings move as one. */
export function HouseScene({ month }: { month: string }) {
  // Seen from afar it is --fit times as big, as much as there is room for, and stands on the same spot.
  const way = {
    "--hill": HILL,
    "--closer": CLOSER,
    "--far-x": NEAR.x - FAR.x * CLOSER,
    "--far-y": NEAR.y - FAR.y * CLOSER,
    "--near-x": FAR.x - 195 - NEAR.x / CLOSER,
    "--near-y": FAR.y - HILL - NEAR.y / CLOSER,
  } as CSSProperties;
  return (
    <>
      <div className="tour-tree" style={way}>
        <svg viewBox="0 0 390 440" aria-hidden="true" className="tour-far">
          <BigTree month={month} view={FAR} />
        </svg>
        <div className="tour-near">
          <svg viewBox="-200 -420 790 880" aria-hidden="true">
            <BigTree month={month} view={NEAR} />
          </svg>
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG file */}
      <img src="/souvenirs/bearcub.svg" alt="" className="tour-souvenir" />
      <Sparks left={63.6} top={56} />
    </>
  );
}

const LETTERS = [
  { look: 2, x: 64, y: 258, turn: -8 },
  { look: 5, x: 150, y: 262, turn: 9 },
  { look: 9, x: 98, y: 214, turn: 14 },
];
const GLASS = "M52 62h196q26 14 26 46v186q0 40-40 40H66q-40 0-40-40V108q0-32 26-46z";

/** A letter drops into the jar, and its lid closes. */
export function JarScene() {
  return (
    <>
      <svg viewBox="0 0 390 440" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
        <Paper d="M62 414h266l16 50H46z" fill="var(--wood)" />
        <ellipse cx="195" cy="412" rx="140" ry="17" fill="var(--wood-lit)" />
        <ellipse cx="195" cy="412" rx="98" ry="10" fill="none" stroke="var(--wood)" strokeWidth="3" opacity="0.5" />
        <Bush x={52} y={440} s={1} fill="var(--woods-3)" />
        <Bush x={344} y={444} s={1.1} fill="var(--woods-3)" />
      </svg>
      <div className="tour-jar">
        <svg viewBox="0 0 300 350" aria-hidden="true" className="absolute inset-0 size-full">
          <path d={GLASS} fill="#eef6f1" opacity={0.5} />
        </svg>
        {LETTERS.map((l) => (
          <span key={l.look} className="tour-letter" style={{ left: `${l.x / 3}%`, top: `${l.y / 3.5}%`, rotate: `${l.turn}deg` }}>
            <SmallEnvelope look={l.look} />
          </span>
        ))}
        <span className="tour-letter tour-new" style={{ left: `${120 / 3}%`, top: `${172 / 3.5}%`, rotate: "-6deg" }}>
          <SmallEnvelope look={0} />
        </span>
        <svg viewBox="0 0 300 350" aria-hidden="true" className="absolute inset-0 size-full">
          <path d={GLASS} fill="none" stroke="#fff" strokeWidth={6} strokeOpacity={0.9} />
          <path d="M46 116v140" stroke="#fff" strokeWidth={9} strokeLinecap="round" opacity={0.5} />
          <path d="M50 66q100 16 200 0" fill="none" stroke="#d4573f" strokeWidth={7} />
        </svg>
        <svg viewBox="0 0 200 52" aria-hidden="true" className="tour-lid">
          <rect y={6} width={200} height={40} rx={8} fill="#9a6a42" />
          <path d="M0 26h200" stroke="#7d5231" strokeWidth={3} />
          <path d="M8 11h184" stroke="#c08f5f" strokeWidth={3} strokeLinecap="round" opacity={0.7} />
        </svg>
      </div>
    </>
  );
}

const STAMPS = ["KE", "GH", "MA", "ZA"];
const MORE = ["EG", "SN"];

/** Four countries stamp the first sheet of a continent, one after the other, and it flips over to the next. */
export function PassportScene({ now }: { now: number }) {
  const sheet = (countries: string[], top: boolean) => (
    <div className="tour-sheet" data-top={top || undefined}>
      <Land of="africa" />
      {countries.map((country, i) => (
        <span key={country} className="tour-stamp" data-n={i} data-old={top ? undefined : ""}>
          <InkStamp stamp={{ country, story: null, at: now }} />
        </span>
      ))}
    </div>
  );
  return (
    <div className="tour-book">
      <div className="tour-page">
        <header>
          <p className="text-[calc(21*var(--u))] leading-[1.15] font-bold">Africa</p>
          <p className="text-[calc(12.5*var(--u))] text-[#6f5c44]">6 of 54 countries</p>
        </header>
        <div className="tour-pad">
          {sheet(MORE, false)}
          {sheet(STAMPS, true)}
          <PadRings />
        </div>
        <Art name="elephants" className="tour-scenery" eager />
      </div>
    </div>
  );
}

function Sparks({ left, top }: { left: number; top: number }) {
  return (
    <span className="tour-sparks" style={{ left: `${left}%`, top: `${top}%` }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} viewBox="0 0 24 24" aria-hidden="true" style={{ rotate: `${i * 72 - 90}deg` }}>
          <path d="M12 1c1.5 7 4 9.5 11 11-7 1.5-9.5 4-11 11-1.5-7-4-9.5-11-11 7-1.5 9.5-4 11-11z" fill="#ffe08a" />
        </svg>
      ))}
    </span>
  );
}

const WIDE = 1560; // four screens of 390

const Ridge = ({ y, rise, fill, steps }: { y: number; rise: number; fill: string; steps: number }) => {
  const w = WIDE / steps;
  return <Paper d={`M-40 ${y}Q${w / 4} ${y - rise} ${w / 2} ${y}${`t${w / 2} 0`.repeat(steps * 2)}V900H-40Z`} fill={fill} drop={-4} />;
};
const pines = (seed: number[], y: number, fill: string): ReactNode =>
  seed.map((x, i) => <Pine key={x} x={x} y={y + (i % 3) * 7} h={74 + ((i * 37) % 48)} fill={fill} />);

/** The forest behind the stops. What is farther away moves less, so walking through it feels deep. */
export const LAYERS: { share: number; picture: ReactNode }[] = [
  {
    share: 0.18,
    picture: (
      <>
        {pines([60, 118, 300, 352, 470, 640, 702, 890], 330, "var(--woods-0)")}
        <Ridge y={330} rise={54} steps={3} fill="var(--woods-0)" />
      </>
    ),
  },
  {
    share: 0.45,
    picture: (
      <>
        {pines([14, 78, 330, 392, 446, 640, 720, 918, 976, 1120, 1190], 410, "var(--woods-1)")}
        <Ridge y={404} rise={40} steps={4} fill="var(--woods-1)" />
      </>
    ),
  },
  {
    share: 1,
    picture: (
      <>
        {pines([-2, 376, 424, 770, 812, 1150, 1196, 1552], 512, "var(--woods-2)")}
        <Ridge y={500} rise={26} steps={4} fill="var(--woods-2)" />
        <Ridge y={552} rise={18} steps={5} fill="var(--woods-3)" />
      </>
    ),
  },
];
