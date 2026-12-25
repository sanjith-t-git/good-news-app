// How letters lie in the jar: round weights that fall, push each other aside and come to rest inside
// the glass. The jar is 300 wide and 350 tall, whatever its size on the screen. No drawing here.

export type Lying = {
  id: string;
  x: number;
  y: number;
  /** Where it was one step ago. The difference is its speed. */
  px: number;
  py: number;
  angle: number;
  spin: number;
  /** Not in someone's hands. */
  inside: boolean;
  /** A finger is on it. */
  held: boolean;
  /** How big it is, next to the others. */
  size: number;
  /** One of its corners is on the floor of the jar. */
  stands: boolean;
};

export const JAR = { width: 300, height: 350 };
/** Where a letter falls in. */
export const NECK = { x: 150, y: 92 };
const R = 21;
const PAPER = { width: 56, height: 36 };
/** A letter in a hand is drawn a little bigger. */
export const IN_HAND = 1.16;
/** As far as a letter reaches: just short of the white outline of the glass. Its lower corners are round, and
 * towards the neck it gets narrower. */
const EDGE = { left: 30.5, right: 269.5, top: 65, bottom: 329.5 };
const FOOT = 33;
const SHOULDER = { x: 30, y: 43 };
const FASTEST = 13;
const CARRIED = 14;
const TOSSED = 8;
/** Slower than this, the pile counts as lying still. */
export const STILL = 0.42;

export const lying = (id: string, x = NECK.x, y = NECK.y, angle = -0.1, size = 1): Lying => ({
  id, x, y, px: x, py: y, angle, spin: 0, inside: true, held: false, size, stands: false,
});

/** How far a spot is beyond the edge of the glass, as the way back. */
function beyond(x: number, y: number): [number, number] {
  const right = x > JAR.width / 2;
  const toSide = right ? EDGE.right - x : x - EDGE.left;
  const low = y > EDGE.bottom - FOOT;
  const [rx, ry] = low ? [FOOT, FOOT] : [SHOULDER.x, SHOULDER.y];
  const dx = rx - toSide;
  const dy = low ? y - (EDGE.bottom - FOOT) : EDGE.top + SHOULDER.y - y;
  let [inwards, back] = [Math.max(0, -toSide), Math.max(0, low ? y - EDGE.bottom : EDGE.top - y)];
  if (dx > 0 && dy > 0) {
    const far = Math.hypot(dx / rx, dy / ry);
    if (far > 1) [inwards, back] = [dx - dx / far, dy - dy / far];
  }
  return [right ? -inwards : inwards, low ? -back : back];
}

/** Keeps a letter inside the glass with all four of its corners, and tells how hard it hit it. */
export function fit(l: Lying) {
  const speed = Math.hypot(l.x - l.px, l.y - l.py);
  const size = l.size * (l.held ? IN_HAND : 1);
  const [w, h] = [(PAPER.width / 2) * size, (PAPER.height / 2) * size];
  const [cos, sin] = [Math.cos(l.angle), Math.sin(l.angle)];
  let hit = false;
  for (const [a, b] of [[-w, -h], [w, -h], [w, h], [-w, h]]) {
    const [dx, dy] = beyond(l.x + a * cos - b * sin, l.y + a * sin + b * cos);
    if (!dx && !dy) continue;
    l.x += dx;
    l.y += dy;
    hit = true;
    if (dy < 0) l.stands = true;
  }
  return hit ? speed : 0;
}

/** One moment further, a sixtieth of a second. */
export function step(all: Lying[]): { fastest: number; glass: number } {
  const letters = all.filter((l) => l.inside);
  let glass = 0;
  for (const l of letters) {
    l.stands = false;
    if (l.held) {
      l.px = l.x;
      l.py = l.y;
      continue;
    }
    let vx = (l.x - l.px) * 0.972;
    let vy = (l.y - l.py) * 0.972 + 0.34;
    const slow = Math.min(1, FASTEST / (Math.hypot(vx, vy) || 1));
    vx *= slow;
    vy *= slow;
    l.px = l.x;
    l.py = l.y;
    l.x += vx;
    l.y += vy;
  }
  for (let round = 0; round < 8; round++) {
    for (let i = 0; i < letters.length; i++) {
      for (let j = i + 1; j < letters.length; j++) {
        const a = letters[i];
        const b = letters[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const over = 2 * R - d;
        if (over <= 0) continue;
        const ux = (dx / d) * over;
        const uy = (dy / d) * over;
        const share = a.held ? 0 : b.held ? 1 : 0.5;
        a.x -= ux * share;
        a.y -= uy * share;
        b.x += ux * (1 - share);
        b.y += uy * (1 - share);
        if (round === 0) {
          // Paper rubs, so a pile doesn't slide apart.
          a.px += (a.x - a.px) * 0.16;
          b.px += (b.x - b.px) * 0.16;
        }
      }
    }
    for (const l of letters) glass = Math.max(glass, fit(l));
  }
  let fastest = 0;
  for (const l of letters) {
    const vx = l.x - l.px;
    l.spin = (l.spin + vx * 0.0035) * 0.9;
    l.angle += l.spin;
    // Paper that stands on a corner tips over until it lies on its edge.
    if (Math.abs(l.angle) > 0.7 || (l.stands && !l.held)) l.angle *= 0.97;
    const at = { x: l.x, y: l.y };
    fit(l); // a corner may have turned past the edge
    l.px += l.x - at.x;
    l.py += l.y - at.y;
    fastest = Math.max(fastest, Math.hypot(vx, l.y - l.py), Math.abs(l.spin) * 20);
  }
  return { fastest, glass };
}

/** The letters already at rest, so the jar doesn't fill up again on every visit. */
export function settled(letters: { id: string; size: number }[]): Lying[] {
  const all = letters.map(({ id, size }, i) =>
    lying(id, 60 + ((i * 53) % 180), 250 - Math.floor(i / 5) * 36, (((i * 37) % 50) - 25) / 60, size),
  );
  for (let i = 0, quiet = 0; i < 400 && quiet < 24; i++) quiet = step(all).fastest < STILL ? quiet + 1 : 0;
  for (const l of all) {
    l.px = l.x;
    l.py = l.y;
    l.spin = 0;
  }
  return all;
}

/** `most` is the fastest a letter gets from a hand, and `along` how much of that is sideways. */
type Touch = { most: number; along: number };
/** A mouse has to cross the pile to reach a letter, so it only lifts the letters a little where they
 * lie. A finger, or a mouse that is held down, takes them along. */
export const RUFFLE: Touch = { most: 1.3, along: 0.3 };
export const PUSH: Touch = { most: 3.2, along: 1 };

/** A finger or a mouse going past at (x, y), having moved by (dx, dy). Tells how much paper moved. */
export function stir(all: Lying[], x: number, y: number, dx: number, dy: number, { most, along }: Touch = PUSH): number {
  const far = Math.hypot(dx, dy);
  const strength = Math.min(26, far);
  if (strength <= 1.2) return 0;
  let moved = 0;
  for (const l of all) {
    if (!l.inside || l.held) continue;
    const ax = l.x - x;
    const ay = l.y - y;
    const d = Math.hypot(ax, ay) || 1;
    const near = 1 - d / 52;
    if (near <= 0) continue;
    const push = (go: number, away: number) => ((go / far) * strength * 0.4 + (away / d) * strength * 0.3) * near;
    const jx = push(dx, ax) * along;
    const jy = push(dy, ay) - strength * 0.22 * near;
    const vx = l.x - l.px;
    const vy = l.y - l.py;
    const speed = Math.hypot(vx + jx, vy + jy) || 1;
    // It may already be faster, from falling. A push never slows it down.
    const share = Math.min(1, Math.max(most, Math.hypot(vx, vy)) / speed);
    l.px = l.x - (vx + jx) * share;
    l.py = l.y - (vy + jy) * share;
    l.spin += Math.max(-most, Math.min(most, jx)) * 0.012;
    moved += Math.hypot((vx + jx) * share - vx, (vy + jy) * share - vy);
  }
  return moved;
}

/** Takes a held letter towards a hand at (x, y), never through the glass. It follows quickly but not at
 * once, so that the letters in its way have time to move. Tells how far it went. */
export function carry(l: Lying, x: number, y: number): { dx: number; dy: number } {
  const from = { x: l.x, y: l.y };
  const far = Math.hypot(x - l.x, y - l.y);
  const share = Math.min(0.55, CARRIED / (far || 1));
  l.x += (x - l.x) * share;
  l.y += (y - l.y) * share;
  fit(l);
  const dx = l.x - from.x;
  const dy = l.y - from.y;
  l.px = l.x;
  l.py = l.y;
  l.spin += dx * 0.0022;
  return { dx, dy };
}

/** Lets go of a letter, which flies on a little the way it was going. */
export function toss(l: Lying, dx: number, dy: number) {
  const share = Math.min(1, TOSSED / (Math.hypot(dx, dy) || 1));
  l.held = false;
  l.px = l.x - dx * share;
  l.py = l.y - dy * share;
}

/** Whether a letter touches another one. */
export const touching = (all: Lying[], l: Lying) =>
  all.some((o) => o !== l && o.inside && Math.hypot(o.x - l.x, o.y - l.y) < 2 * R + 4);

/** The lid is off: everything jumps a little. */
export function hop(all: Lying[]) {
  for (const l of all) {
    if (!l.inside) continue;
    l.py += 4 + Math.random() * 6;
    l.px += Math.random() * 5 - 2.5;
  }
}

/** The letter at a spot, or null. */
export function nearest(all: Lying[], x: number, y: number): Lying | null {
  let best: Lying | null = null;
  let far = 30;
  for (const l of all) {
    const d = Math.hypot(l.x - x, l.y - y);
    if (l.inside && d < far) [best, far] = [l, d];
  }
  return best;
}
