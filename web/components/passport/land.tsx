// The land behind the stamps of each continent: a far, a middle and a near layer, and a few things that
// stand on them. It is pale on purpose, so that the stamps stay the first thing seen.

type Shape = keyof typeof SHAPES;
type Land = {
  sky: string;
  /** The far, middle and near land, then any further colors its things need. */
  colors: string[];
  far: string;
  snow?: string;
  mid: string;
  near: string;
  /** Things of the third color and on are drawn in front of the near land's back edge. A negative size faces the other way. */
  things: [shape: Shape, color: number, x: number, y: number, size: number][];
};

const SHAPES = {
  acacia: "M-3 2L-2-32L-17-52L-13-53L0-38L14-55L18-53L4-32L5 2ZM-46-51Q-42-65-17-67Q0-78 19-69Q43-67 47-52Q22-46 0-50Q-22-45-46-51Z",
  giraffe: "M0 0V-32Q-3-45 9-48L25-53L36-91Q37-97 43-97L43-103H45.5L46-97L58-91Q60-87 54-86L46-87L41-60L38-42L37 0H32L30-32H10L6 0Z",
  llama: "M0 0V-24Q-4-30 0-34Q4-38 12-36H30L33-56Q33-63 39-64L40-71L43-64L45-71L46-63L54-58Q55-54 49-53L44-53L43-30Q42-24 40-22V0H35V-20H9L6 0Z",
  pine: "M0-41L6.5-25H3.3L9.5-12.6H4.8L12 1H-12L-4.8-12.6H-9.5L-3.3-25H-6.5Z",
  cypress: "M-2 2V-4Q-9-10-8-26Q-6-46 0-58Q6-46 8-26Q9-10 2-4V2Z",
  palm: "M-3 2Q4-28-1-58L3-59Q9-28 4 2ZM1-58Q-12-74-32-60Q-36-56-38-48Q-22-60 1-56ZM1-58Q-8-80-26-80Q-30-79-34-75Q-14-74 1-56ZM1-58Q6-80 24-82Q30-81 33-77Q16-75 2-56ZM1-58Q18-72 34-58Q38-54 39-46Q22-60 1-56ZM1-58Q-14-60-22-40Q-10-52 2-55ZM1-58Q18-56 24-38Q12-50 0-55Z",
  torii: "M-24 2H-18L-16-44H-22ZM18 2H24L22-44H16ZM-27-34V-29H27V-34ZM-36-52L-33-43Q0-38 33-43L36-52Q0-46-36-52Z",
  mill: "M-11 2L-7-42H7L11 2ZM-9-42Q0-56 9-42Z",
  church: "M-12 2V-26H0V-44L6-68L12-44V2ZM-34 2V-20L-28-31H-12L-10-20V2Z",
  cactus: "M-4 2V-40Q-4-46 0-46Q4-46 4-40V-20H10V-30Q10-34 13-34Q16-34 16-30V-14H4V2ZM-4-12H-15V-26Q-15-30-12-30Q-9-30-9-26V-18H-4Z",
  penguin: "M-9-2Q-13-20-8-31Q-7-42 0-43Q7-42 8-34L13-32L8-30Q13-18 9-2ZM-12 0Q-6-5 0-1Q6-5 12 0Z",
  belly: "M-5-4Q-8-18-3-27Q1-31 4-26Q8-16 5-4Z",
  pagoda: "M-17 1V-18H17V1ZM-30 -14Q-18.6 -19 -13.6 -27H13.6Q18.6 -19 30 -14ZM-15 -23V-39H15V-23ZM-26 -35Q-16.12 -40 -12 -48H12Q16.12 -40 26 -35ZM-12 -44V-58H12V-44ZM-22 -54Q-13.64 -59 -9.6 -67H9.6Q13.64 -59 22 -54ZM-9 -63V-75H9V-63ZM-18 -71Q-11.16 -76 -7.2 -84H7.2Q11.16 -76 18 -71ZM-2-80L0-102L2-80Z",
  sails: "M-1-9V-52Q-20-28-20-9ZM3-9V-44Q17-26 18-9Z",
  hull: "M-24-6H24Q18 4 12 4H-13Q-20 4-24-6Z",
  blades: "M-1.2-44H1.2V-52H7V-86H-1.2Z",
};

const LANDS: Record<string, Land> = {
  africa: {
    sky: "#f9deb3",
    colors: ["#f5d9ac", "#ebc595", "#ddb184"],
    far: "M0 150C60 148 92 120 138 92L163 81Q186 76 210 81L240 94C290 125 340 146 420 150V274H0Z",
    snow: "M138 92L163 81Q186 76 210 81L240 94Q222 105 206 96Q190 109 172 97Q157 104 138 92Z",
    mid: "M0 205Q105 189 210 202.6T420 205V274H0Z",
    near: "M0 255Q105 241 210 252.9T420 255V274H0Z",
    things: [
      ["acacia", 1, 88, 199, 1.05],
      ["acacia", 1, 352, 203, 0.78],
      ["giraffe", 2, 214, 252, 0.8],
      ["giraffe", 2, 150, 250, 0.6],
    ],
  },
  asia: {
    sky: "#f7ded6",
    colors: ["#efd5d0", "#e0c1bf", "#caacaf"],
    far: "M0 150C80 146 120 108 164 60L174 52H200L210 60C254 108 300 146 420 150V274H0Z",
    snow: "M164 60L174 52H200L210 60L226 77L211 72L200 86L187 72L173 87L163 73L148 77Z",
    mid: "M0 205Q105 191 210 202.9T420 205V274H0Z",
    near: "M0 255Q105 239 210 252.6T420 255V274H0Z",
    things: [
      ["pagoda", 1, 326, 203, 1.05],
      ["pine", 1, 376, 205, 0.95],
      ["pine", 1, 279, 203, 0.8],
      ["torii", 2, 112, 248, 1.05],
    ],
  },
  europe: {
    sky: "#dfe9e4",
    colors: ["#d7deda", "#c8d6bb", "#b2c5a7"],
    far: "M0 150L52 112L84 130L142 78L192 126L236 100L292 140L346 112L420 150V274H0Z",
    snow: "M142 78L121 97L133 94L142 102L152 95L162 98Z",
    mid: "M0 205Q105 185 210 202T420 205V274H0Z",
    near: "M0 255Q105 239 210 252.6T420 255V274H0Z",
    things: [
      ["mill", 1, 322, 202, 1.15],
      ["blades", 1, 322, 202, 1.15],
      ["church", 1, 110, 192, 0.95],
      ["cypress", 2, 24, 250, 0.7],
      ["cypress", 2, 48, 248, 0.78],
      ["cypress", 2, 72, 246, 0.86],
      ["cypress", 2, 372, 256, 0.75],
      ["cypress", 2, 396, 256, 0.65],
    ],
  },
  "north-america": {
    sky: "#f8e1c3",
    colors: ["#f2cfb0", "#ddcba6", "#bbc4a2"],
    far: "M0 150H34L46 98H112L126 132L136 150H186L192 78Q206 72 222 78L230 150H296L308 106H376L390 150H420V274H0Z",
    mid: "M0 205Q105 193 210 203.2T420 205V274H0Z",
    near: "M0 255Q105 241 210 252.9T420 255V274H0Z",
    things: [
      ["pine", 1, 52, 201, 1.15],
      ["pine", 1, 76, 203, 0.97],
      ["pine", 1, 98, 201, 0.79],
      ["pine", 1, 352, 203, 1.15],
      ["pine", 1, 378, 201, 0.97],
      ["cactus", 2, 296, 256, 1.05],
      ["cactus", 2, 338, 258, -0.7],
    ],
  },
  "south-america": {
    sky: "#e3ecd3",
    colors: ["#d3e0cb", "#bdd3b4", "#a5c1a0"],
    far: "M0 150C32 146 50 108 74 72Q90 46 106 74C120 108 142 130 168 118Q196 56 220 46Q242 54 264 118C300 146 350 148 420 150V274H0Z",
    mid: "M0 205Q105 191 210 202.9T420 205V274H0Z",
    near: "M0 255Q105 239 210 252.6T420 255V274H0Z",
    things: [
      ["llama", 1, 304, 206, 0.95],
      ["llama", 1, 262, 204, 0.7],
      ["palm", 2, 66, 250, 1.05],
      ["palm", 2, 104, 248, -0.75],
      ["palm", 2, 392, 257, 0.8],
    ],
  },
  oceania: {
    sky: "#ddece9",
    colors: ["#efc9ac", "#96c6c6", "#eedaa8", "#8bb191", "#fdf6e7", "#b18f73"],
    far: "M52 212Q66 112 98 103Q180 86 262 102Q306 108 330 212Z",
    mid: "M0 205q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0q17.5-13 35 0V274H0Z",
    near: "M0 255Q105 237 210 252.3T420 255V274H0Z",
    things: [
      ["sails", 4, 316, 203, 1.05],
      ["hull", 5, 316, 203, 1.05],
      ["sails", 4, 222, 203, 0.6],
      ["hull", 5, 222, 203, 0.6],
      ["palm", 3, 72, 248, 1.1],
      ["palm", 3, 116, 248, -0.72],
    ],
  },
  antarctica: {
    sky: "#e0e7f0",
    colors: ["#dfe4e2", "#cdd9dc", "#eff0e8", "#a9afb0", "#fcf5e6"],
    far: "M0 150L38 118L70 124L104 84L132 112L168 72L206 118L250 98L286 132L330 90L372 128L420 150V274H0Z",
    mid: "M0 205H60L78 184H150L166 200H262L284 176H352L372 205H420V274H0Z",
    near: "M0 255Q105 243 210 253.2T420 255V274H0Z",
    things: [
      ["penguin", 3, 150, 250, 1],
      ["belly", 4, 150, 250, 1],
      ["penguin", 3, 182, 252, 0.8],
      ["belly", 4, 182, 252, 0.8],
      ["penguin", 3, 290, 254, 0.9],
      ["belly", 4, 290, 254, 0.9],
    ],
  },
};

export function Land({ of }: { of: string }) {
  const { sky, colors, far, snow, mid, near, things } = LANDS[of];
  const put = (behind: boolean) =>
    things
      .filter(([, color]) => behind === (color === 1))
      .map(([shape, color, x, y, size], i) => (
        <g key={i} fill={colors[color]} transform={`translate(${x} ${y}) scale(${size} ${Math.abs(size)})`}>
          {shape === "blades" ? (
            [20, 110, 200, 290].map((turn) => <path key={turn} d={SHAPES.blades} transform={`rotate(${turn} 0 -44)`} />)
          ) : (
            <path d={SHAPES[shape]} />
          )}
        </g>
      ));
  return (
    <span aria-hidden="true" className="book-land" style={{ backgroundImage: `linear-gradient(transparent, ${sky} 60%)` }}>
      <svg viewBox="0 64 420 200">
        <g transform="translate(0 30) scale(1 0.8)">
          <path d={far} fill={colors[0]} />
          {snow && <path d={snow} fill="#fffaf0" />}
        </g>
        <path d={mid} fill={colors[1]} />
        {put(true)}
        <path d={near} fill={colors[2]} />
        {put(false)}
      </svg>
    </span>
  );
}
