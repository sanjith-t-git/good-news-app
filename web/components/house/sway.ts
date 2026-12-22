// The things on the shelves stand loose: a mouse brushing past tips them, and they rock until they
// stand still again. On a phone they rock a little when their shelf is pushed along.

type Rocking = { el: HTMLElement; wide: number; lean: number; speed: number; up: number; rise: number };

const PULL = 190; // how strongly a thing goes back to standing straight, and how fast it loses its swing
const DRAG = 3.8;
const MOST = 11; // degrees, and less for something wide
const FASTEST = 170; // degrees in a second
const PUSH = 3.4; // degrees in a second, for every pixel of the mouse
const BESIDE = 0.3; // how much of a push the things next to it feel

export function watchSway(room: HTMLElement) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const all = new Map<Element, Rocking>();
  const stays = new AbortController();
  const on = { passive: true, signal: stays.signal };
  let frame = 0;
  let last = 0;

  const step = (now: number) => {
    const secs = Math.min(0.032, (now - last) / 1000);
    last = now;
    for (const [thing, r] of all) {
      r.speed += (-PULL * r.lean - DRAG * r.speed) * secs;
      r.lean = Math.max(-MOST, Math.min(MOST, r.lean + r.speed * secs));
      r.rise += (-320 * r.up - 13 * r.rise) * secs;
      r.up = Math.max(0, r.up + r.rise * secs);
      const rests = Math.abs(r.lean) < 0.05 && Math.abs(r.speed) < 0.6 && r.up < 0.05 && Math.abs(r.rise) < 1;
      // It stands on the edge it leans to, so its foot never goes through the shelf.
      const lean = r.lean * Math.min(1, 62 / r.wide);
      const up = r.up + (r.wide / 2) * Math.sin((Math.abs(lean) * Math.PI) / 180);
      r.el.style.transform = rests ? "" : `translateY(${(-up).toFixed(2)}px) rotate(${lean.toFixed(2)}deg)`;
      if (rests) all.delete(thing);
    }
    frame = all.size ? requestAnimationFrame(step) : 0;
  };
  const push = (thing: Element | null, by: number, hop = 0) => {
    const el = thing?.firstElementChild as HTMLElement | null | undefined; // the picture
    if (!thing || !el) return;
    const r = all.get(thing) ?? { el, wide: el.getBoundingClientRect().width || 1, lean: 0, speed: 0, up: 0, rise: 0 };
    all.set(thing, r);
    r.speed = Math.max(-FASTEST, Math.min(FASTEST, r.speed + by));
    r.rise += hop;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  let over: Element | null = null;
  let x = 0;
  room.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      const thing = (e.target as Element).closest(".thing");
      const by = thing && over ? (e.clientX - x) * PUSH : 0;
      if (thing && thing !== over) push(thing, Math.sign(e.clientX - x || 1) * 34, 62);
      over = thing;
      x = e.clientX;
      if (!thing || !by) return;
      push(thing, by);
      push(thing.previousElementSibling, by * BESIDE);
      push(thing.nextElementSibling, by * BESIDE);
    },
    on,
  );
  room.addEventListener("pointerleave", () => (over = null), on);

  const shelves = new Map<EventTarget, number>();
  room.addEventListener(
    "scroll",
    (e) => {
      const shelf = e.target as Element;
      const by = shelf.scrollLeft - (shelves.get(shelf) ?? 0);
      shelves.set(shelf, shelf.scrollLeft);
      for (const thing of shelf.querySelectorAll(".thing")) push(thing, Math.max(-14, Math.min(14, by)) * 0.8);
    },
    { ...on, capture: true },
  );
  return () => {
    stays.abort();
    cancelAnimationFrame(frame);
    for (const r of all.values()) r.el.style.transform = "";
  };
}
