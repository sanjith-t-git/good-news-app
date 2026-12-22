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
};

export const JAR = { width: 300, height: 350 };
/** Where a letter falls in. */
export const NECK = { x: 150, y: 92 };
const R = 21;
const WALL = { left: 31, right: 269, top: 72, bottom: 335 };
const CORNER = { left: 80, right: 220, y: 286, r: 49 };
const FASTEST = 13;
/** Slower than this, the pile counts as lying still. */
export const STILL = 0.42;

export const lying = (id: string, x = NECK.x, y = NECK.y, angle = -0.1): Lying => ({
  id, x, y, px: x, py: y, angle, spin: 0, inside: true, held: false,
});

/** Keeps a letter inside the glass, and tells how hard it hit it. */
function bounce(l: Lying) {
  const speed = Math.hypot(l.x - l.px, l.y - l.py);
  const x = Math.min(WALL.right - R, Math.max(WALL.left + R, l.x));
  let hit = x !== l.x;
  l.x = x;
  if (l.y > WALL.bottom - R) {
    l.y = WALL.bottom - R;
    hit = true;
  } else l.y = Math.max(WALL.top + R, l.y);
  const cx = l.x < CORNER.left ? CORNER.left : l.x > CORNER.right ? CORNER.right : null;
  if (cx !== null && l.y > CORNER.y) {
    const far = Math.hypot(l.x - cx, l.y - CORNER.y);
    const most = CORNER.r - R;
    if (far > most) {
      l.x = cx + ((l.x - cx) / far) * most;
      l.y = CORNER.y + ((l.y - CORNER.y) / far) * most;
      hit = true;
    }
  }
  return hit ? speed : 0;
}

/** One moment further, a sixtieth of a second. */
export function step(all: Lying[]): { fastest: number; glass: number } {
  const letters = all.filter((l) => l.inside);
  let glass = 0;
  for (const l of letters) {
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
    for (const l of letters) glass = Math.max(glass, bounce(l));
  }
  let fastest = 0;
  for (const l of letters) {
    const vx = l.x - l.px;
    l.spin = (l.spin + vx * 0.0035) * 0.9;
    l.angle += l.spin;
    if (Math.abs(l.angle) > 0.7) l.angle *= 0.97;
    fastest = Math.max(fastest, Math.hypot(vx, l.y - l.py), Math.abs(l.spin) * 20);
  }
  return { fastest, glass };
}

/** The letters already at rest, so the jar doesn't fill up again on every visit. */
export function settled(ids: string[]): Lying[] {
  const all = ids.map((id, i) =>
    lying(id, 60 + ((i * 53) % 180), 250 - Math.floor(i / 5) * 36, (((i * 37) % 50) - 25) / 60),
  );
  for (let i = 0, quiet = 0; i < 400 && quiet < 24; i++) quiet = step(all).fastest < STILL ? quiet + 1 : 0;
  for (const l of all) {
    l.px = l.x;
    l.py = l.y;
    l.spin = 0;
  }
  return all;
}

/** A finger or a mouse going past at (x, y), having moved by (dx, dy). Tells how much paper moved. */
export function stir(all: Lying[], x: number, y: number, dx: number, dy: number): number {
  const far = Math.hypot(dx, dy);
  const speed = Math.min(26, far);
  if (speed <= 1.2) return 0;
  let moved = 0;
  for (const l of all) {
    if (!l.inside || l.held) continue;
    const ax = l.x - x;
    const ay = l.y - y;
    const d = Math.hypot(ax, ay) || 1;
    const near = 1 - d / 52;
    if (near <= 0) continue;
    const push = (go: number, away: number) => ((go / far) * speed * 0.4 + (away / d) * speed * 0.3) * near;
    const jx = push(dx, ax);
    const jy = push(dy, ay) - speed * 0.22 * near;
    l.px -= jx;
    l.py -= jy;
    l.spin += jx * 0.012;
    moved += Math.hypot(jx, jy);
  }
  return moved;
}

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
