// Telling one sideways push on a trackpad from the next. After the fingers lift, a trackpad goes on
// sending ever smaller steps for up to a second, so waiting for silence would hold up a reader who
// pushes several times in a row.

export type Push = {
  /** Which way, 1 or -1. */
  way: number;
  most: number;
  /** The smallest step since the push began to slow down, or Infinity while it hasn't. */
  low: number;
};

/** This long without a step ends a push. The one who listens counts it with a timer and not from the
 * steps' own times: a busy page gets its steps late, and that is no pause. */
export const PAUSE_MS = 250;

/** Takes in one step of `by` pixels and says whether a new push begins with it: when there is none,
 * the other way, or when steps that had become smaller grow again. */
export function nextStep(push: Push | null, by: number): { push: Push; fresh: boolean } {
  const step = Math.abs(by);
  const way = Math.sign(by);
  const start = { push: { way, most: step, low: Infinity }, fresh: true };
  if (!push) return start;
  if (way !== push.way && step > 1) return start;
  if (step > push.low * 1.5 + 3) return start;
  const most = Math.max(push.most, step);
  const slowing = push.low < Infinity || step < most * 0.6;
  return { push: { way: push.way, most, low: slowing ? Math.min(push.low, step) : Infinity }, fresh: false };
}
