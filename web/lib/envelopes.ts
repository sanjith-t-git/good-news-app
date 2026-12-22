// What the envelopes in the jar look like: paper, pattern, flap, closing, and sometimes a stamped address
// side up. The first ones are chosen by hand. After those, every number gets a mix of its own.

export const PAPERS = {
  sun: "#f2be3a",
  rose: "#e9a0a0",
  cream: "#fbf1dc",
  sage: "#9db07f",
  brick: "#d4573f",
  sky: "#8fb7c9",
  kraft: "#c99a66",
  lilac: "#b9a3cf",
  teal: "#5f9a8f",
  peach: "#f2b48c",
  navy: "#46618a",
  mint: "#bfe0cc",
} as const;
export type Paper = keyof typeof PAPERS;
export type Pattern = "dots" | "stripes" | "diagonal" | "gingham" | "hearts" | "stars" | "leaves" | "waves" | "flowers";
/** A pattern is white or dark, whichever shows on the paper, or in one of three colors. */
export type Print = Pattern | `${Pattern}-${"rose" | "brick" | "navy"}`;
export type Closing = "heart" | "star" | "leaf" | "moon" | "flower" | "sunny" | "button" | "bow" | "tape" | "tape2";
export type Stamp = "tree" | "sun" | "heart" | "sea" | "house" | "night" | "bloom";

export type Look = {
  paper: Paper;
  /** On the lower part, which holds the letter. */
  pocket?: Print;
  flap: "point" | "round" | "flat";
  flapPaper?: Paper;
  /** On the flap. */
  top?: Print;
  closing: Closing;
  lining: [Paper, Pattern];
  trim?: "edge" | "twine" | "air";
  /** It lies in the jar with its address up. */
  stamp?: Stamp;
  sticker?: Closing;
  band?: Pattern;
  size: number;
};

const CHOSEN: Look[] = [
  { paper: "rose", flap: "point", closing: "heart", lining: ["cream", "hearts"], trim: "edge", size: 1 },
  { paper: "kraft", flap: "flat", closing: "button", lining: ["brick", "gingham"], size: 0.96 },
  { paper: "sky", flap: "round", closing: "moon", lining: ["navy", "stars"], top: "waves-navy", flapPaper: "cream", size: 1.06 },
  { paper: "cream", flap: "point", closing: "bow", lining: ["rose", "dots"], pocket: "flowers-rose", flapPaper: "rose", size: 0.98 },
  { paper: "brick", flap: "point", closing: "star", lining: ["sun", "stripes"], trim: "edge", size: 1.04 },
  { paper: "sage", flap: "round", closing: "leaf", lining: ["cream", "leaves"], pocket: "leaves", size: 0.94 },
  { paper: "cream", flap: "point", closing: "heart", lining: ["sky", "stripes"], stamp: "sea", trim: "air", size: 1.05 },
  { paper: "lilac", flap: "point", closing: "flower", lining: ["sun", "dots"], pocket: "dots", size: 1 },
  { paper: "sun", flap: "flat", closing: "tape", lining: ["teal", "waves"], flapPaper: "cream", stamp: "tree", sticker: "flower", size: 1.02 },
  { paper: "teal", flap: "point", closing: "star", lining: ["cream", "stars"], pocket: "stripes", size: 0.95 },
  { paper: "peach", flap: "round", closing: "heart", lining: ["rose", "hearts"], top: "hearts", flapPaper: "brick", trim: "edge", size: 1.07 },
  { paper: "navy", flap: "point", closing: "moon", lining: ["sky", "stars"], pocket: "stars", size: 0.97 },
  { paper: "mint", flap: "point", closing: "sunny", lining: ["sun", "flowers"], stamp: "bloom", band: "stripes", size: 1 },
  { paper: "kraft", flap: "point", closing: "tape2", lining: ["cream", "dots"], flapPaper: "cream", stamp: "heart", band: "gingham", size: 1.05 },
  { paper: "cream", flap: "flat", closing: "button", lining: ["sun", "gingham"], pocket: "gingham-brick", flapPaper: "brick", size: 0.96 },
  { paper: "sky", flap: "point", closing: "flower", lining: ["cream", "waves"], stamp: "house", trim: "air", size: 1.04 },
  { paper: "sun", flap: "round", closing: "sunny", lining: ["brick", "stripes"], pocket: "diagonal", size: 0.98 },
  { paper: "rose", flap: "flat", closing: "tape", lining: ["mint", "leaves"], pocket: "stripes", size: 1.02 },
  { paper: "cream", flap: "round", closing: "leaf", lining: ["sage", "leaves"], top: "leaves", flapPaper: "sage", trim: "edge", size: 0.95 },
  { paper: "brick", flap: "point", closing: "heart", lining: ["rose", "hearts"], stamp: "sun", sticker: "star", size: 1.06 },
  { paper: "teal", flap: "point", closing: "flower", lining: ["peach", "flowers"], top: "flowers", flapPaper: "mint", size: 1 },
  { paper: "lilac", flap: "round", closing: "star", lining: ["navy", "stars"], stamp: "night", sticker: "heart", size: 0.97 },
  { paper: "kraft", flap: "point", closing: "bow", lining: ["brick", "dots"], trim: "twine", size: 1.04 },
  { paper: "mint", flap: "flat", closing: "button", lining: ["cream", "dots"], pocket: "dots", flapPaper: "teal", size: 0.95 },
  { paper: "peach", flap: "point", closing: "sunny", lining: ["sun", "waves"], stamp: "sea", band: "diagonal", size: 1.02 },
  { paper: "navy", flap: "round", closing: "star", lining: ["cream", "stripes"], flapPaper: "sky", trim: "edge", size: 0.98 },
  { paper: "sun", flap: "point", closing: "heart", lining: ["rose", "hearts"], pocket: "hearts", flapPaper: "brick", size: 1 },
];

const from = <T,>(list: readonly T[], n: number) => list[n % list.length];
const COLORS = Object.keys(PAPERS) as Paper[];
const PRINTS: Pattern[] = ["dots", "stripes", "diagonal", "gingham", "hearts", "stars", "leaves", "waves", "flowers"];
const CLOSINGS: Closing[] = ["heart", "star", "leaf", "moon", "flower", "sunny", "button", "bow", "tape", "tape2"];
const STAMPS: Stamp[] = ["tree", "sun", "heart", "sea", "house", "night", "bloom"];

/** The same number always gives the same envelope. */
export function lookOf(n: number): Look {
  if (n < CHOSEN.length) return CHOSEN[n];
  const paper = from(COLORS, n * 5);
  const other = from(COLORS, n * 5 + 3 + (Math.floor(n / 12) % 7));
  const kind = n % 4; // printed below, printed on the flap, plain with an edge, or address up
  return {
    paper,
    flap: from(["point", "round", "flat"] as const, Math.floor(n / 2)),
    flapPaper: kind === 1 || n % 5 === 0 ? other : undefined,
    pocket: kind === 0 ? from(PRINTS, Math.floor(n / 4)) : undefined,
    top: kind === 1 ? from(PRINTS, Math.floor(n / 4) + 4) : undefined,
    trim: kind === 2 ? (n % 3 ? "edge" : "twine") : kind === 3 && n % 3 === 0 ? "air" : undefined,
    closing: from(CLOSINGS, n * 3 + 1),
    lining: [other, from(PRINTS, n * 4 + 1)],
    stamp: kind === 3 ? from(STAMPS, Math.floor(n / 4)) : undefined,
    sticker: kind === 3 && n % 3 === 1 ? from(CLOSINGS, n) : undefined,
    band: kind === 3 && n % 3 === 2 ? from(PRINTS, Math.floor(n / 3)) : undefined,
    size: 0.95 + (n % 7) * 0.02,
  };
}
