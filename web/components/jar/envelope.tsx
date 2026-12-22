import type { ReactNode } from "react";
import { lookOf, PAPERS, type Closing, type Look, type Paper, type Pattern, type Print, type Stamp } from "@/lib/envelopes";

// Drawn in a box of 270 by 170. The small envelope in the jar and the big one that opens are the same
// drawing, only with thinner lines when it is big.

export const ENVELOPE = { width: 270, height: 170, flap: 108 };
const INK = "#1d1509";
const CREAM = "#fffaf0";

/** `share` of `other` mixed into a color. */
const mix = (color: string, other: string, share: number) =>
  `#${[1, 3, 5]
    .map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * (1 - share) + parseInt(other.slice(i, i + 2), 16) * share))
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("")}`;

const PATTERNS: Record<Pattern, [width: number, height: number, draw: (paint: string) => ReactNode]> = {
  dots: [34, 34, (paint) => <><circle cx="9" cy="9" r="6" fill={paint}/><circle cx="26" cy="26" r="6" fill={paint}/></>],
  stripes: [26, 26, (paint) => <><path d="M0 0h11v26H0z" fill={paint}/></>],
  diagonal: [28, 28, (paint) => <><path d="M-7 21 21-7M7 35 35 7" stroke={paint} strokeWidth="9"/></>],
  gingham: [36, 36, (paint) => <><path d="M0 0h18v36H0z" fill={paint} opacity=".6"/><path d="M0 0h36v18H0z" fill={paint} opacity=".6"/></>],
  hearts: [44, 40, (paint) => <><path d="M11 21C3 14 2 10 2 8a4.8 4.8 0 0 1 9-2 4.8 4.8 0 0 1 9 2c0 2-1 6-9 13zM33 41c-8-7-9-11-9-13a4.8 4.8 0 0 1 9-2 4.8 4.8 0 0 1 9 2c0 2-1 6-9 13z" fill={paint}/></>],
  stars: [46, 44, (paint) => <><path d="M12 1l3.4 7.600L23 12l-7.6 3.400L12 23l-3.4-7.600L1 12l7.6-3.400zM35 22l3 6.5 6.5 3-6.5 3-3 6.5-3-6.5-6.5-3 6.5-3z" fill={paint}/></>],
  leaves: [48, 46, (paint) => <><path d="M4 20Q6 4 22 4 20 20 4 20zM26 42Q28 26 44 26 42 42 26 42z" fill={paint}/></>],
  waves: [44, 24, (paint) => <><path d="M0 12q11-13 22 0t22 0" fill="none" stroke={paint} strokeWidth="6"/></>],
  flowers: [50, 48, (paint) => <><g fill={paint}><circle cx="13" cy="6" r="5"/><circle cx="6" cy="13" r="5"/><circle cx="20" cy="13" r="5"/><circle cx="13" cy="20" r="5"/><circle cx="38" cy="30" r="5"/><circle cx="31" cy="37" r="5"/><circle cx="45" cy="37" r="5"/><circle cx="38" cy="44" r="5"/></g></>],
};
const PAINTS = {
  light: "rgb(255 255 255 / 0.62)",
  dark: "rgb(29 21 9 / 0.2)",
  brick: "rgb(212 87 63 / 0.5)",
  navy: "rgb(70 97 138 / 0.42)",
  rose: "rgb(217 110 125 / 0.6)",
};

/** The patterns every envelope on the page uses. Drawn once, before them. */
export function EnvelopePatterns() {
  return (
    <svg aria-hidden="true" className="absolute size-0">
      <defs>
        {Object.entries(PATTERNS).flatMap(([name, [width, height, draw]]) =>
          Object.entries(PAINTS).map(([paint, color]) => (
            <pattern key={name + paint} id={`env-${name}-${paint}`} width={width} height={height} patternUnits="userSpaceOnUse">
              {draw(color)}
            </pattern>
          )),
        )}
        <pattern id="env-air" width="56" height="56" patternUnits="userSpaceOnUse" patternTransform="skewX(-35)">
          <path d="M0 0h56v56H0z" fill={CREAM} />
          <path d="M0 0h15v56H0z" fill="#d4573f" />
          <path d="M28 0h15v56H28z" fill="#46618a" />
        </pattern>
      </defs>
    </svg>
  );
}

const FLAPS: Record<Look["flap"], string> = {
  point: "M8 0h254q8 2 3 8L143 103q-8 6-16 0L5 8q-5-6 3-8z",
  round: "M6 0h258q7 3 3 12Q222 108 135 108T3 12Q-1 3 6 0z",
  flat: "M6 0h258q7 3 4 10L214 98q-5 9-15 9H71q-10 0-15-9L2 10Q-1 3 6 0z",
};
const POCKET = "M0 10Q0 4 5 8L127 98q8 6 16 0L265 8q5-4 5 2V160q0 10-10 10H10q-10 0-10-10z";
const BODY = "M10 0h250q10 0 10 10v150q0 10-10 10H10q-10 0-10-10V10Q0 0 10 0z";
const FOOT = "M0 144h270v16q0 10-10 10H10q-10 0-10-10z";

function Wax({ color, children }: { color: string; children: ReactNode }) {
  return (
    <>
      <path
        d="M-3-25q9-3 14 3 10 1 11 10 6 8 0 15-1 11-12 12-8 7-16 1-12 1-15-9-8-7-2-15 0-11 10-12 4-5 10-5z"
        fill={mix(color, INK, 0.25)}
      />
      <circle r="18" fill={color} />
      {children}
    </>
  );
}

const CLOSINGS: Record<Closing, ReactNode> = {
  heart: (
    <Wax color="#b8402f">
      <path d="M0 11C-9 4-11 0-11-4A5.8 5.8 0 0 1 0-6 5.8 5.8 0 0 1 11-4C11 0 9 4 0 11z" fill="#fffaf0"/>
    </Wax>
  ),
  star: (
    <Wax color="#d39b22">
      <path d="M0-13 3.6-4.4 13-3.8 5.8 2.2 8.2 11.4 0 6.2-8.2 11.4-5.8 2.2-13-3.8-3.6-4.400z" fill="#fffaf0"/>
    </Wax>
  ),
  leaf: (
    <Wax color="#2f7d5a">
      <path d="M-9 9Q-9-10 10-10 10 9-9 9z" fill="#fffaf0"/><path d="M-9 9 5-5" stroke="#2f7d5a" strokeWidth="3"/>
    </Wax>
  ),
  moon: (
    <Wax color="#46618a">
      <path d="M4-12A12 12 0 1 0 11 6 10 10 0 0 1 4-12z" fill="#fffaf0"/>
    </Wax>
  ),
  flower: (
    <>
      <g fill="#fffaf0" stroke="#1d1509" strokeOpacity=".22" strokeWidth="2"><circle cy="-15" r="10"/><circle cx="14" cy="-5" r="10"/><circle cx="9" cy="12" r="10"/><circle cx="-9" cy="12" r="10"/><circle cx="-14" cy="-5" r="10"/></g><circle r="9" fill="#f2be3a"/>
    </>
  ),
  sunny: (
    <>
      <path d="M0-26V26M-26 0H26M-18-18 18 18M18-18-18 18" stroke="#d4573f" strokeWidth="7" strokeLinecap="round"/><circle r="16" fill="#f2be3a"/>
    </>
  ),
  button: (
    <>
      <path d="M-3 0C-34 10-24 34 2 26M3 0c30 8 24 34-6 28" fill="none" stroke="#fffaf0" strokeWidth="5" strokeLinecap="round"/><circle r="15" fill="#7d5231"/><circle r="15" fill="none" stroke="#54391f" strokeWidth="3"/><circle cx="-5" r="3" fill="#fffaf0"/><circle cx="5" r="3" fill="#fffaf0"/>
    </>
  ),
  bow: (
    <>
      <path d="M0 0C-12-24-36-20-34-3S-10 12 0 0zM0 0c12-24 36-20 34-3S10 12 0 0z" fill="#d4573f"/><path d="M-2 4-16 28M2 4 16 28" stroke="#d4573f" strokeWidth="8" strokeLinecap="round"/><circle r="8" fill="#a93f2c"/>
    </>
  ),
  tape: (
    <>
      <g transform="rotate(-7)"><path d="M-17-34h34v68h-34z" fill="#8fc7bb"/><path d="M-17-24h34M-17-8h34M-17 8h34M-17 24h34" stroke="#fffaf0" strokeWidth="7"/></g>
    </>
  ),
  tape2: (
    <>
      <g transform="rotate(5)"><path d="M-46-14h92v28h-92z" fill="#f2be3a"/><circle cx="-32" r="6" fill="#fffaf0"/><circle cx="-11" r="6" fill="#fffaf0"/><circle cx="11" r="6" fill="#fffaf0"/><circle cx="32" r="6" fill="#fffaf0"/></g>
    </>
  ),
};

const STAMPS: Record<Stamp, [ground: string, picture: ReactNode]> = {
  tree: [
    "#8fb7c9",
    <>
      <path d="M24 12 10 36h8L8 48h32L30 36h8z" fill="#2f7d5a"/><path d="M20 48h8v7h-8z" fill="#7d5231"/>
    </>,
  ],
  sun: [
    "#f2b48c",
    <>
      <circle cx="24" cy="30" r="13" fill="#f2be3a"/><path d="M4 44q20-12 40 0v12H4z" fill="#d4573f"/>
    </>,
  ],
  heart: [
    "#fbdcdc",
    <>
      <path transform="translate(24 32) scale(1.5)" d="M0 11C-9 4-11 0-11-4A5.8 5.8 0 0 1 0-6 5.8 5.8 0 0 1 11-4C11 0 9 4 0 11z" fill="#d4573f"/>
    </>,
  ],
  sea: [
    "#fbe6ae",
    <>
      <path d="M4 38q10-9 20 0t20 0v18H4z" fill="#46618a"/><path d="M23 11v23H9zM27 16v18h11z" fill="#fffaf0"/><path d="M8 35h32l-6 8H14z" fill="#d4573f"/>
    </>,
  ],
  house: [
    "#bfe0cc",
    <>
      <path d="M24 12 6 30h36z" fill="#d4573f"/><path d="M11 30h26v23H11z" fill="#fffaf0"/><path d="M20 38h9v15h-9z" fill="#7d5231"/>
    </>,
  ],
  night: [
    "#46618a",
    <>
      <path d="M30 14A15 15 0 1 0 38 40 13 13 0 0 1 30 14z" fill="#ffe08a"/><circle cx="37" cy="20" r="3" fill="#fffaf0"/><circle cx="13" cy="15" r="2.5" fill="#fffaf0"/>
    </>,
  ],
  bloom: [
    "#d9e6c8",
    <>
      <path d="M24 34v22" stroke="#2f7d5a" strokeWidth="5"/><g fill="#d4573f"><circle cx="24" cy="17" r="7"/><circle cx="33" cy="24" r="7"/><circle cx="30" cy="34" r="7"/><circle cx="18" cy="34" r="7"/><circle cx="15" cy="24" r="7"/></g><circle cx="24" cy="26" r="6" fill="#f2be3a"/>
    </>,
  ],
};

/** The shape again, in a pattern that shows on its paper. */
function Printed({ d, print, on }: { d: string; print?: Print; on: Paper }) {
  if (!print) return null;
  const [name, paint = on === "cream" || on === "mint" ? "dark" : "light"] = print.split("-");
  return <path d={d} fill={`url(#env-${name}-${paint})`} />;
}
const Edge = ({ d, width }: { d: string; width: number }) => (
  <path d={d} fill="none" stroke={INK} strokeOpacity={0.32} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);

type Part = { look: Look; /** How thick its lines are. */ line: number; /** How big its seal is. */ seal?: number };

/** What is behind the letter, seen once the flap is up. */
export function Inside({ look }: { look: Look }) {
  const [paper, print] = look.lining;
  return (
    <>
      <path d={BODY} fill={PAPERS[paper]} />
      <Printed d={BODY} print={print} on={paper} />
      <path d={BODY} fill={INK} opacity={0.2} />
    </>
  );
}

export function Pocket({ look, line }: Part) {
  return (
    <>
      <path d={POCKET} fill={PAPERS[look.paper]} />
      <Printed d={POCKET} print={look.pocket} on={look.paper} />
      {look.trim === "edge" && (
        <path
          d="M14 40v106q0 10 10 10h222q10 0 10-10V40"
          fill="none"
          stroke={look.paper === "cream" ? "#d4573f" : CREAM}
          strokeWidth={6}
          strokeDasharray="14 9"
          opacity={0.85}
        />
      )}
      {look.trim === "twine" && (
        <>
          <path d="M0 126h270" stroke={look.paper === "cream" ? "#46618a" : CREAM} strokeWidth={7} />
          <path d="M0 136h270" stroke={look.paper === "brick" ? "#f2be3a" : "#d4573f"} strokeWidth={5} />
        </>
      )}
      {look.trim === "air" && <path d="M0 154h270v6q0 10-10 10H10q-10 0-10-10z" fill="url(#env-air)" />}
      <Edge d="M5 165 112 88M265 165 158 88" width={line} />
      <Edge d={POCKET} width={line} />
    </>
  );
}

const flapColor = (look: Look) => (look.flapPaper ? PAPERS[look.flapPaper] : mix(PAPERS[look.paper], INK, 0.12));

/** The flap with its seal, pointing down. */
export function FlapShut({ look, line, seal = 1 }: Part) {
  return (
    <>
      <path d={FLAPS[look.flap]} fill={flapColor(look)} />
      <Printed d={FLAPS[look.flap]} print={look.top} on={look.flapPaper ?? look.paper} />
      <Edge d={FLAPS[look.flap]} width={line} />
      <g transform={`translate(135 ${look.flap === "flat" ? 92 : 100}) scale(${seal})`}>{CLOSINGS[look.closing]}</g>
    </>
  );
}

/** The same flap from behind, with the lining on it. */
export function FlapOpen({ look, line }: Part) {
  const [paper, print] = look.lining;
  const d = FLAPS[look.flap];
  return (
    <>
      <path d={d} fill={flapColor(look)} />
      <g transform="translate(13.5 0) scale(0.9)">
        <path d={d} fill={PAPERS[paper]} />
        <Printed d={d} print={print} on={paper} />
      </g>
      <Edge d={d} width={line} />
    </>
  );
}

/** The side with the address and the stamp. */
export function Front({ look, line, seal = 1 }: Part) {
  const [ground, picture] = STAMPS[look.stamp ?? "heart"];
  const ink = look.paper === "navy" ? CREAM : INK;
  const small = seal > 1;
  return (
    <>
      <path d={BODY} fill={PAPERS[look.paper]} />
      {look.trim === "air" && <path fillRule="evenodd" d={`${BODY}M16 16v138h238V16z`} fill="url(#env-air)" />}
      {look.band && (
        <>
          <path d={FOOT} fill={look.paper === "brick" ? "#f2be3a" : look.paper === "kraft" ? "#46618a" : "#d4573f"} />
          <path d={FOOT} fill={`url(#env-${look.band}-light)`} />
        </>
      )}
      {look.sticker && <g transform={`translate(222 128) scale(${seal})`}>{CLOSINGS[look.sticker]}</g>}
      <g fill="none" stroke={ink} strokeOpacity={0.62} strokeWidth={6} strokeLinecap="round">
        <path d="M42 92q9-12 17 0t17 0 17 0 17 0 15-3" />
        <path d="M42 113q8-10 15 0t15 0 15 0h30" />
        <path d="M42 134q8-10 15 0t15 0 14-2" />
      </g>
      <g fill="none" stroke={ink} strokeOpacity={0.42} strokeWidth={5}>
        <circle cx={140} cy={48} r={23} />
        <path d="M160 34q9-8 18 0t18 0M163 48q9-8 18 0t18 0M160 62q9-8 18 0t18 0" />
      </g>
      <g transform={small ? "translate(176 18) rotate(3) scale(1.25)" : "translate(190 22) rotate(3)"}>
        <path d="M-3-3h54v66H-3z" fill={CREAM} />
        <path d="M-3-3h54v66H-3z" fill="none" stroke={CREAM} strokeWidth={7} strokeDasharray="0 9" strokeLinecap="round" />
        <path d="M4 5h40v51H4z" fill={ground} />
        <svg x={4} y={5} width={40} height={51} viewBox="4 5 40 51">
          {picture}
        </svg>
      </g>
      <Edge d={BODY} width={line} />
    </>
  );
}

/** A letter as it lies in the jar. */
export function SmallEnvelope({ look: number }: { look: number }) {
  const look = lookOf(number);
  return (
    <svg viewBox="0 0 270 170" aria-hidden="true" className="block size-full overflow-visible">
      <path d={BODY} transform="translate(5 14)" fill={INK} opacity={0.24} />
      {look.stamp ? (
        <Front look={look} line={7} seal={1.3} />
      ) : (
        <>
          <path d={BODY} fill={PAPERS[look.paper]} />
          <Pocket look={look} line={6} />
          <FlapShut look={look} line={7} seal={1.45} />
        </>
      )}
    </svg>
  );
}
