// The tree slides aside for a room that opens next to it. The browser could do this by itself, but Safari
// then stumbled on the way: a CSS transition of the transform drew the whole tree again first, and one of
// the number behind it left a bare strip of sky, because Safari drew only what would be seen at the end.

const TIMING = { duration: 380, easing: "cubic-bezier(0.3, 0.1, 0.2, 1)" }; // the same as the room's in app/globals.css

const now = new WeakMap<HTMLElement, { at: number; stop: () => void }>();

/** Moves the tree to `to` pixels from its place, from wherever it is. */
export function makeWay(tree: HTMLElement, to: number, glide: boolean) {
  const before = now.get(tree);
  before?.stop();
  const from = before?.at ?? 0;
  const put = (at: number) => {
    now.set(tree, { at, stop });
    tree.style.setProperty("--shift", `${at.toFixed(2)}px`);
  };
  let frame = 0;
  // It moves nothing itself. It only says how far along the way is.
  const clock = new Animation(new KeyframeEffect(null, null, { ...TIMING, fill: "forwards" }));
  const stop = () => {
    cancelAnimationFrame(frame);
    clock.cancel();
  };
  if (!glide || from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) return put(to);
  const step = () => {
    const part = clock.effect?.getComputedTiming().progress ?? 0;
    put(from + (to - from) * part);
    if (part < 1) frame = requestAnimationFrame(step);
  };
  clock.play();
  frame = requestAnimationFrame(step);
  now.set(tree, { at: from, stop });
}
