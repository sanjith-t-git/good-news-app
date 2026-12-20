// The tree is seen from two distances and nothing in between: all of it, or close up. It is drawn
// once for each, so that both are sharp. While the view moves, both drawings follow one camera and
// cover each other exactly, so the change between them can't be seen. A pinch holds that camera
// for as long as the fingers are down, and then it settles on one of the two.

const ZOOM_MS = 620;
const EASE = "cubic-bezier(0.35, 0, 0.1, 1)";
const FADE_MS = 90;

export type Zoom = ReturnType<typeof makeZoom>;

export function makeZoom(box: HTMLElement, closer: boolean) {
  const [far, near, scroller] = [".tree-far", ".tree-near", "[data-scroller]"].map((q) => box.querySelector<HTMLElement>(q)!);
  let target = closer ? 1 : 0;
  let at = target; // 0 is the whole tree, 1 is close up
  let held = false; // fingers are down, and only they move the camera
  let run: { from: number; moves: Animation[] } | null = null;

  const size = () => near.offsetHeight / far.offsetHeight; // how much bigger the close one is drawn
  const camera = (p: number) => {
    const s = size();
    const top = scroller.scrollTop;
    return {
      far: `translateY(${-top * p}px) scale(${1 + p * (s - 1)})`,
      near: `translateY(${top * (1 - p)}px) scale(${(1 + p * (s - 1)) / s})`,
    };
  };
  const state = (name: "whole" | "moving" | "close") => {
    box.dataset.zoom = name;
  };

  /** Stop where the camera is now. */
  function hold() {
    if (!run) return;
    const { from, moves } = run;
    run = null;
    at = from + (target - from) * (moves[0].effect?.getComputedTiming().progress ?? 1);
    draw(at);
    for (const m of moves) m.cancel();
  }

  function draw(p: number) {
    at = p;
    const resting = p === 0 || p === 1;
    const view = camera(p);
    far.style.transform = resting ? "" : view.far;
    near.style.transform = resting ? "" : view.near;
    // Never quite gone, so that the phone has the close drawing ready before the first tap.
    near.style.opacity = p === 0 ? "0.001" : "1";
    state(p === 0 ? "whole" : p === 1 ? "close" : "moving");
  }

  function go(to: number, calm = false) {
    if (held || (to === target && (run || at === to))) return;
    hold();
    target = to;
    if (calm || at === to) return draw(to);
    const [a, b] = [camera(at), camera(to)];
    const duration = Math.max(240, ZOOM_MS * Math.abs(to - at) ** 0.7);
    const timing: KeyframeAnimationOptions = { duration, easing: EASE, fill: "both" };
    const moves = [
      far.animate([{ transform: a.far }, { transform: b.far }], timing),
      near.animate([{ transform: a.near }, { transform: b.near }], timing),
      near.animate([{ opacity: at === 0 ? 0 : 1 }, { opacity: to }], {
        duration: FADE_MS,
        delay: to ? 0 : duration - FADE_MS,
        fill: "both",
      }),
    ];
    state("moving");
    const mine = (run = { from: at, moves });
    Promise.all(moves.map((m) => m.finished)).then(
      () => {
        if (run !== mine) return;
        run = null;
        draw(to);
        for (const m of moves) m.cancel();
      },
      () => {},
    );
  }

  /** Make this height on the screen the one that stays in place while the view comes closer. */
  const aim = (y: number) => {
    if (at === 0) scroller.scrollTop = y * size() - y;
  };

  draw(at);
  return {
    go,
    aim,
    hold,
    grab() {
      hold();
      held = true;
    },
    letGo() {
      held = false;
    },
    /** Follow a pinch. The camera stops at both ends. */
    pinch(from: number, ratio: number) {
      const s = size();
      draw(Math.min(1, Math.max(0, ((1 + from * (s - 1)) * ratio - 1) / (s - 1))));
    },
    get at() {
      return at;
    },
    /** The view it rests on, or is on its way to. */
    get closer() {
      return target === 1;
    },
  };
}

/** Two fingers on the tree. A small pinch is enough to change the view, and `settle` hears which. */
export function watchPinch(box: HTMLElement, zoom: Zoom, settle: (closer: boolean) => void) {
  let pinch: { from: number; apart: number } | null = null;
  const top = () => box.getBoundingClientRect().top;
  const apart = ([a, b]: TouchList) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const stop = (e: Event) => e.cancelable && e.preventDefault();
  const stays = new AbortController();
  const on = { passive: false, signal: stays.signal };

  box.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 2) return;
      stop(e);
      zoom.grab();
      zoom.aim((e.touches[0].clientY + e.touches[1].clientY) / 2 - top());
      pinch = { from: zoom.at, apart: Math.max(1, apart(e.touches)) };
    },
    on,
  );
  box.addEventListener(
    "touchmove",
    (e) => {
      if (!pinch || e.touches.length !== 2) return;
      stop(e);
      zoom.pinch(pinch.from, apart(e.touches) / pinch.apart);
    },
    on,
  );
  const end = (e: TouchEvent) => {
    if (!pinch || e.touches.length > 1) return;
    const moved = zoom.at - pinch.from;
    const closer = Math.abs(moved) < 0.12 ? pinch.from > 0.5 : moved > 0;
    pinch = null;
    zoom.letGo();
    settle(closer);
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
