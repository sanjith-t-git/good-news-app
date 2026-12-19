// The numbers behind pulling a list down to refresh it.

/** Where the page rests while new stories load, in pixels. */
export const HOLD = 76;
/** Letting go past this point refreshes. */
export const ENOUGH = 66;
const LIMIT = 150;

/** How far the page moves for a finger that moved `dy`: nearly with it at first, then less and
 * less, like a spring. */
export const give = (dy: number) => (dy <= 0 ? 0 : LIMIT * (1 - Math.exp(-dy / 190)));

/** The acorn in the gap: squashed flat at first, round when there is enough, then stretched. */
export function squeeze(y: number) {
  const near = Math.min(1, y / ENOUGH);
  const past = Math.max(0, (y - ENOUGH) / (LIMIT - ENOUGH));
  return { x: 1.3 - 0.3 * near - 0.18 * past, y: 0.35 + 0.65 * near + 0.4 * past };
}
