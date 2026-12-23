// On a wide screen the tree is seen from two distances and nothing in between: all of it, or close up. It is drawn
// once for each, so that both are sharp. While the view moves, only the far drawing is seen, made
// bigger. The close one comes in once the camera has arrived, where the two cover each other exactly.
// The close drawing must not be seen smaller than it is: it is only as wide as the screen, so its two
// edges would run across the picture. On a phone there is one view and no zoom (climb.tsx).
//
// A pinch only says which way to go. Following the fingers first and settling afterwards felt like two
// zooms, one after the other, with a stop in between.
//
// While the view moves, the page around it stays as it is: a new address, or telling the browser which
// drawing can be used, goes through everything. That waits until the camera has come to rest.

/** The way from one place to another, for a part of the time from 0 to 1. It sets off with the speed it
 * is given (in ways per whole time), and comes to rest without a jolt. */
export function glide(from: number, to: number, speed = 0) {
  const way = to - from;
  // Faster than this it would shoot past the end and come back.
  const v = way ? Math.min(2.5, Math.max(0, speed / way)) : 0;
  return (t: number) => from + way * (v * t + (10 - 6 * v) * t ** 3 + (8 * v - 15) * t ** 4 + (6 - 3 * v) * t ** 5);
}

/** 0 is the whole tree, 1 is close up. In between, every step makes the tree bigger by the same share: a
 * steady growth in pixels would look fast at first and slow at the end. `size` is how much bigger the
 * close one is, and `top` how far down it is. */
function cameraAt(u: number, size: number, top: number) {
  const scale = size ** u;
  return { scale, down: size === 1 ? 0 : (-top * (scale - 1)) / (size - 1) };
}

const ZOOM_MS = 780;
const LEAST_MS = 300;
const FADE_MS = 140;
/** How long the camera has stood still before the page hears of it. */
const QUIET_MS = 180;
const HIDDEN = "0.001";
/** How fast a pinch sets off, in ways per whole time. From a standstill it would seem to hesitate. */
const PUSH = 0.9;

/** Everything that moves in one drawing goes on from where it is in the other. Otherwise the birds, the
 * smoke and the fireflies would jump when one drawing takes the other's place. */
function keepTime(from: Element, to: Element) {
  const parts = (tree: Element) => [...tree.querySelectorAll(".live")];
  const moves = (tree: Element) => new Map(tree.getAnimations({ subtree: true }).map((m) => [(m.effect as KeyframeEffect).target, m]));
  const [a, b] = [moves(from), moves(to)];
  const others = parts(to);
  parts(from).forEach((part, i) => {
    const [now, then] = [a.get(part), b.get(others[i])];
    if (now && then) then.currentTime = now.currentTime;
  });
}

export type Zoom = ReturnType<typeof makeZoom>;

type Listener = {
  /** The camera sets off. */
  left: (closer: boolean) => void;
  /** It has come to rest. */
  arrived: (closer: boolean) => void;
};

export function makeZoom(box: HTMLElement, closer: boolean, { left, arrived }: Listener) {
  const [far, near, scroller] = [".tree-far", ".tree-near", "[data-scroller]"].map((q) => box.querySelector<HTMLElement>(q)!);
  let target = closer ? 1 : 0;
  let at = target;
  let run: { path: (t: number) => number; duration: number; moves: Animation[] } | null = null;

  let telling = 0;
  const tell = () => {
    clearTimeout(telling);
    telling = window.setTimeout(() => arrived(target === 1), QUIET_MS);
  };

  // How much bigger the close one is drawn, and how far down it is. Read once for each move, because
  // reading them makes the browser work out the page.
  let size = 1;
  let top = 0;
  const measure = () => {
    size = near.offsetHeight / far.offsetHeight || 1;
    top = scroller.scrollTop;
  };
  const camera = (u: number) => {
    const { scale, down } = cameraAt(u, size, top);
    return `translateY(${down}px) scale(${scale})`;
  };

  function rest(to: number) {
    at = target = to;
    if (to && !("awake" in near.dataset)) {
      near.dataset.awake = "";
      keepTime(far, near);
    } else if (!to) delete near.dataset.awake;
    // It stays under the close drawing, which fades in over it. And it is never without a transform: the
    // first one would cost a few pictures.
    far.style.transform = camera(to);
    // Never quite gone, so that the phone has the close drawing ready before the first pinch.
    near.style.opacity = to ? "1" : HIDDEN;
    box.dataset.zoom = to ? "close" : "whole";
    tell();
  }

  function draw(u: number) {
    at = u;
    far.style.transform = camera(u);
    near.style.opacity = HIDDEN;
    if (box.dataset.zoom !== "moving") box.dataset.zoom = "moving";
  }

  /** Stop where the camera is now, and say how fast it was going, per millisecond. */
  function hold() {
    if (!run) return 0;
    const { path, duration, moves } = run;
    run = null;
    const t = moves[0].effect?.getComputedTiming().progress ?? 1;
    draw(path(t));
    for (const m of moves) m.cancel();
    return t < 1 ? (path(Math.min(1, t + 0.01)) - path(t)) / (0.01 * duration) : 0;
  }

  function go(to: number, { calm = false, push = 0 } = {}) {
    if (to === target) return;
    clearTimeout(telling);
    if (box.dataset.zoom !== "moving") measure();
    const speed = hold();
    target = to;
    left(to === 1);
    const way = Math.abs(to - at);
    if (calm || way < 0.002) return rest(to);
    const duration = Math.max(LEAST_MS, ZOOM_MS * way ** 0.6);
    const first = speed ? speed * duration : push * (to - at);
    const path = glide(at, to, first);
    const steps = Array.from({ length: 31 }, (_, i) => ({ transform: camera(path(i / 30)) }));
    const leaves = box.dataset.zoom === "close";
    box.dataset.zoom = "moving";
    const moves = [
      far.animate(steps, { duration, fill: "both" }),
      // On the way out it fades while the far drawing has hardly begun to move.
      near.animate([{ opacity: leaves ? 1 : HIDDEN }, { opacity: HIDDEN }], { duration: 80, fill: "both" }),
    ];
    const mine = (run = { path, duration, moves });
    moves[0].finished.then(
      () => {
        if (run !== mine) return;
        run = null;
        rest(to);
        for (const m of moves) m.cancel();
        if (to) near.animate([{ opacity: HIDDEN }, { opacity: 1 }], FADE_MS);
      },
      () => {},
    );
  }

  /** Make this height on the screen the one that stays in place while the view comes closer. */
  const aim = (y: number) => {
    if (box.dataset.zoom !== "whole") return;
    measure();
    scroller.scrollTop = y * size - y;
    top = scroller.scrollTop;
  };

  measure();
  rest(at);
  clearTimeout(telling); // it hasn't been anywhere
  // A tap on the way would go in where the house is no longer, or not yet.
  const wait = (e: Event) => box.dataset.zoom === "moving" && e.stopPropagation();
  box.addEventListener("click", wait, true);
  return {
    go,
    aim,
    stop() {
      hold();
      clearTimeout(telling);
      box.removeEventListener("click", wait, true);
    },
    /** The view it rests on, or is on its way to. */
    get closer() {
      return target === 1;
    },
  };
}

/** How much further apart or closer together two fingers must be to mean something. */
const MEANT = 1.09;
/** And to turn around in the same pinch. Fingers draw together a little when they are lifted. */
const TURNED = 1.3;

/** Two fingers on the tree. A small pinch is enough to change the view, and `settle` hears which way. */
export function watchPinch(box: HTMLElement, zoom: Zoom, settle: (closer: boolean, push?: number) => void) {
  let start = 0; // how far apart the fingers were, or 0 without a pinch
  let way = 0; // where this pinch has gone: 1 is closer, -1 is away
  const top = () => box.getBoundingClientRect().top;
  const apart = ([a, b]: TouchList) => Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  const middle = ([a, b]: TouchList) => (a.clientY + b.clientY) / 2 - top();
  const stop = (e: Event) => e.cancelable && e.preventDefault();
  const stays = new AbortController();
  const on = { passive: false, signal: stays.signal };

  box.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 2) return;
      stop(e);
      start = apart(e.touches);
      way = 0;
      zoom.aim(middle(e.touches));
    },
    on,
  );
  box.addEventListener(
    "touchmove",
    (e) => {
      if (!start || e.touches.length !== 2) return;
      stop(e);
      const now = apart(e.touches);
      const to = now > start ? 1 : -1;
      if (Math.max(now / start, start / now) < (way === -to ? TURNED : MEANT)) return;
      settle(to === 1, PUSH);
      way = to;
      start = now; // the fingers may still change their mind
    },
    on,
  );
  const end = (e: TouchEvent) => {
    if (e.touches.length < 2) start = 0;
  };
  box.addEventListener("touchend", end, on);
  box.addEventListener("touchcancel", end, on);
  // An iPhone would zoom the whole page.
  box.addEventListener("gesturestart", stop, on);
  // A pinch on a trackpad.
  box.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey) return;
      stop(e);
      if (Math.abs(e.deltaY) < 1) return;
      if (e.deltaY < 0) zoom.aim(e.clientY - top());
      settle(e.deltaY < 0);
    },
    on,
  );
  return () => stays.abort();
}
