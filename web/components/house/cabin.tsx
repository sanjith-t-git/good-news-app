import { monthIndex, monthName, type Room } from "@/lib/house";
import { Board, Flower, Glow, Paper, WALLS } from "./paper";

export const SIGN = "#fffaf0";
const FLOWERS = ["#d4573f", "#f2be3a", "#e9a0a0"];

/** Four shapes of little house, so that no two neighbors look the same. */
function Roof({ x, y, shape }: { x: number; y: number; shape: number }) {
  const chimney = <Board x={x + 26} y={y - 124} w={17} h={34} fill="#a5583f" />;
  const tiles = (rows: [number, number][]) => (
    <path
      d={rows.map(([half, dy]) => `M${x - half} ${y - dy}h${half * 2}`).join("")}
      stroke="#1d1509"
      strokeWidth={3}
      strokeDasharray="11 5"
      opacity={0.22}
    />
  );
  if (shape === 1) {
    // A thatched dome
    return (
      <>
        {chimney}
        <Paper d={`M${x - 76} ${y - 66}Q${x - 66} ${y - 126} ${x} ${y - 128}T${x + 76} ${y - 66}q-10 8-19 0t-19 0-19 0-19 0-19 0-19 0-19 0-19 0z`} fill="#d9a441" />
        <path d={`M${x - 50} ${y - 84}q8-20 24-28M${x - 18} ${y - 78}q2-24 10-38M${x + 22} ${y - 78}q-2-20-8-32M${x + 52} ${y - 84}q-6-16-18-24`} stroke="#a8752a" strokeWidth={3} fill="none" strokeLinecap="round" />
      </>
    );
  }
  if (shape === 2) {
    // A tall, steep roof with a round window
    return (
      <>
        {chimney}
        <Paper d={`M${x - 72} ${y - 66}Q${x - 24} ${y - 96} ${x} ${y - 146}Q${x + 24} ${y - 96} ${x + 72} ${y - 66}Z`} fill="var(--roof-2)" />
        {tiles([[46, 78], [30, 92]])}
        <circle cx={x} cy={y - 102} r={10} fill={SIGN} />
        <circle cx={x} cy={y - 102} r={7} fill="#ffdf8a" />
      </>
    );
  }
  if (shape === 3) {
    // A barn roof
    return (
      <>
        {chimney}
        <Paper d={`M${x - 74} ${y - 66}L${x - 56} ${y - 98}L${x} ${y - 122}L${x + 56} ${y - 98}L${x + 74} ${y - 66}Z`} fill="var(--roof-3)" />
        {tiles([[60, 78], [50, 92]])}
      </>
    );
  }
  return (
    <>
      {chimney}
      <Paper d={`M${x - 74} ${y - 68}L${x} ${y - 124}L${x + 74} ${y - 68}Z`} fill="var(--roof-1)" />
      {tiles([[54, 79], [36, 93]])}
    </>
  );
}

/** One month's house on its platform, which `HouseLife` brings to life. */
export function Cabin({ room, x, y, i }: { room: Room; x: number; y: number; i: number }) {
  return (
    <>
      <Paper d={`M${x - 60} ${y + 10}l46 42h12l-42-42zM${x + 60} ${y + 10}l-46 42h-12l42-42z`} fill="var(--wood-dark)" />
      <Paper d={`M${x - 82} ${y}h164v12h-164z`} fill="var(--wood)" />
      <Board x={x - 58} y={y - 78} w={116} h={78} fill={WALLS[monthIndex(room.key)]} />
      <path d={`M${x - 58} ${y - 52}h116M${x - 58} ${y - 26}h116`} stroke="#1d1509" strokeWidth={2} opacity={0.13} />
      <Roof x={x} y={y} shape={i % 4} />
      <Glow x={x - 21} y={y - 41} r={50} />
      <Board x={x - 49} y={y - 63} w={56} h={42} fill={SIGN} r={3} />
      <rect x={x - 45} y={y - 59} width={48} height={34} fill="#ffdf8a" />
      {[0, 1, 2, 3].map((k) => (
        <Flower key={k} x={x - 44 + k * 15} y={y - 15} h={7} fill={FLOWERS[(k + i) % 3]} />
      ))}
      <Board x={x - 52} y={y - 19} w={62} h={10} fill="#8a5a3a" />
      <rect x={x + 17} y={y - 57} width={32} height={57} rx={15} fill="#ffe9a8" />
      <g data-door style={{ transformOrigin: `${x + 17}px 0` }}>
        <path d={`M${x + 17} ${y}v-42a16 15 0 0 1 32 0v42z`} fill="#3e7a5c" />
        <path d={`M${x + 25} ${y - 44}h16v12h-16z`} fill="#ffdf8a" />
        <circle cx={x + 42} cy={y - 22} r={3} fill="#f2be3a" />
      </g>
      <path
        d={`M${x - 80} ${y}v-22M${x - 66} ${y}v-22M${x + 80} ${y}v-22M${x + 66} ${y}v-22M${x - 82} ${y - 21}h20M${x + 62} ${y - 21}h20`}
        stroke="var(--wood-lit)"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <Board x={x - 50} y={y + 4} w={100} h={24} fill={SIGN} r={5} />
      <text x={x} y={y + 21} fontSize={14} fontWeight={600} textAnchor="middle" fill="#13241b">
        {monthName(room.key)}
      </text>
    </>
  );
}
