import { Board, Pine } from "./paper";

const SEASONS = [
  { sky: "#cfe0e6", ground: "#f4f7f5", trees: ["#5d8272", "#7a9c8c"] },
  { sky: "#c9e4d6", ground: "#7db06f", trees: ["#3b7056", "#4f8a64"] },
  { sky: "#bfe0ea", ground: "#5f9c5c", trees: ["#3b7056", "#4f8a64"] },
  { sky: "#ecd9b4", ground: "#b9713a", trees: ["#c98a3c", "#a8552c"] },
];

/** A room's window, with the season outside. */
export function SeasonWindow({ month }: { month: number }) {
  const season = Math.floor(((month + 1) % 12) / 3);
  const { sky, ground, trees } = SEASONS[season];
  return (
    <svg viewBox="0 0 112 92" aria-hidden="true" className="h-full w-auto">
      <Board x={0} y={0} w={110} h={88} fill="#f3e6d2" r={4} />
      <svg x={6} y={6} width={98} height={76} viewBox="0 0 100 78" preserveAspectRatio="xMidYMid slice">
        <path d="M0 0h100v80H0z" fill={sky} />
        <circle cx={76} cy={20} r={10} fill="#f2be3a" />
        <path d="M0 56Q30 42 60 54T100 50V80H0z" fill={ground} />
        <Pine x={24} y={62} h={34} fill={trees[0]} />
        <Pine x={44} y={66} h={24} fill={trees[1]} />
        {season === 0 &&
          [12, 34, 52, 66, 88, 78, 20].map((x, i) => <circle key={x} cx={x} cy={8 + i * 9} r={2} fill="#fff" />)}
      </svg>
      <path d="M55 6v76M6 44h98" stroke="#f3e6d2" strokeWidth={5} />
    </svg>
  );
}
