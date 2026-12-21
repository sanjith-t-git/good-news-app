import type { ReactNode } from "react";
import { dayOf, linesOf, lookOf, type Shape, type Stamp } from "@/lib/passport";
import { placeName } from "@/lib/present";

const FRAMES: Record<Shape, ReactNode> = {
  oval: (
    <>
      <ellipse cx="80" cy="60" rx="77" ry="56" strokeWidth="3.5" />
      <ellipse cx="80" cy="60" rx="71" ry="50" strokeWidth="1.4" />
    </>
  ),
  box: (
    <>
      <rect x="4" y="6" width="152" height="108" rx="12" strokeWidth="3.5" />
      <rect x="10" y="12" width="140" height="96" rx="7" strokeWidth="1.4" />
    </>
  ),
  hex: (
    <>
      <path d="M34 5h92l31 55-31 55H34L3 60z" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M38 11.5h84l28 48.5-28 48.5H38L10 60z" strokeWidth="1.4" strokeLinejoin="round" />
    </>
  ),
  ticket: (
    <>
      <path d="M14 6h132q0 10 10 10v88q-10 0-10 10H14q0-10-10-10V16q10 0 10-10z" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M16 21h128M16 99h128" strokeWidth="1.4" strokeDasharray="3 4" />
    </>
  ),
};

const WIDEST = 116; // what fits inside every frame
const LETTER = 0.62; // how wide a letter of the font is, next to its height

/** A country's stamp in one color of ink. Its paper shows through. */
export function InkStamp({ stamp, className }: { stamp: Stamp; className?: string }) {
  const { name, flag } = placeName(stamp.country);
  const { shape, ink, tilt } = lookOf(stamp.country);
  const lines = linesOf(name);
  const day = dayOf(stamp.at);
  const longest = Math.max(...lines.map((l) => l.length));
  const size = Math.min(lines.length > 1 ? 15.5 : 19, WIDEST / (longest * LETTER));
  const two = lines.length > 1;
  return (
    <svg
      viewBox="0 0 160 120"
      role="img"
      aria-label={`${name}, ${day}`}
      className={className}
      style={{ transform: `rotate(${tilt}deg)`, overflow: "visible" }}
    >
      <g fill="none" stroke={ink}>
        {FRAMES[shape]}
      </g>
      <g textAnchor="middle" fill={ink}>
        <text x="80" y={two ? 39 : 48} fontSize={two ? 25 : 32}>
          {flag}
        </text>
        {lines.map((line, i) => (
          <text key={line} x="80" y={two ? 57 + i * (size + 1) : 71} fontSize={size} fontWeight="700">
            {line}
          </text>
        ))}
        <text x="80" y={two ? 91 : 90} fontSize="12.5" fontWeight="500">
          {day}
        </text>
      </g>
    </svg>
  );
}
