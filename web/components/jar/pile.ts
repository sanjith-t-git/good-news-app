import { hop, JAR, lying, NECK, nearest, settled, step, STILL, stir, type Lying } from "@/lib/jar";
import { clink, rustle } from "@/lib/sound";

/** Where a letter is on the screen: its middle, how wide it is there, and how it is turned. */
export type Spot = { x: number; y: number; width: number; angle: number };
export type InPile = { id: string; size: number };

const WIDE = 56;
const TALL = 36;
const TAP = 9; // how far a finger may slip and still mean the letter it landed on
const QUIET = 24; // steps without movement before the drawing stops
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Moves the letters on the page. React draws them once, and this puts them where they lie. */
export class Pile {
  private letters: Lying[] = [];
  private drawn = new Map<string, HTMLElement>();
  private sizes = new Map<string, number>();
  private waiting = new Set<string>();
  private filled = false;
  private frame = 0;
  private quiet = 0;
  private near: string | null = null;
  private hand: { x: number; y: number; dx: number; dy: number } | null = null;
  private pressed: { id: string | null; x: number; y: number } | null = null;
  private stopListening = new AbortController();
  private resized = new ResizeObserver(() => this.draw());

  constructor(
    private jar: HTMLElement,
    private onPick: (id: string) => void,
  ) {
    const signal = this.stopListening.signal;
    jar.addEventListener("pointermove", this.move, { signal });
    jar.addEventListener("pointerdown", this.press, { signal });
    jar.addEventListener("pointerup", this.lift, { signal });
    jar.addEventListener("pointercancel", this.lift, { signal });
    jar.addEventListener("pointerleave", this.leave, { signal });
    this.resized.observe(jar);
  }

  stop() {
    this.stopListening.abort();
    this.resized.disconnect();
    cancelAnimationFrame(this.frame);
  }

  /** A letter that is on its way, and falls in only when drop() is called. */
  expect(id: string) {
    this.waiting.add(id);
  }

  /** The letters that are on the page now. */
  sync(all: InPile[]) {
    this.drawn = new Map([...this.jar.querySelectorAll<HTMLElement>("[data-letter]")].map((e) => [e.dataset.letter!, e]));
    this.sizes = new Map(all.map((l) => [l.id, l.size]));
    if (!this.filled) {
      this.letters = settled(all.map((l) => l.id));
      this.filled = true;
    } else {
      const before = new Map(this.letters.map((l) => [l.id, l]));
      this.letters = all.map(({ id }) => {
        const known = before.get(id);
        if (known) return known;
        const l = lying(id);
        l.inside = !this.waiting.has(id);
        return l;
      });
      if (calm()) this.rest();
      else this.wake();
    }
    this.draw();
  }

  /** Takes a letter out. null when it isn't lying in the jar. */
  take(id: string): Spot | null {
    const l = this.letters.find((o) => o.id === id && o.inside);
    if (!l) return null;
    l.inside = false;
    l.held = false;
    this.hand = null;
    this.near = null;
    const spot = this.spot(l.x, l.y, l.angle, this.sizes.get(id));
    if (!calm()) this.wake();
    this.draw();
    return spot;
  }

  /** The opening of the jar, for a letter on its way in. */
  neck(size = 1) {
    return this.spot(NECK.x, NECK.y, -0.1, size);
  }

  /** Lets a letter fall in, onto the others. */
  drop(id: string) {
    this.waiting.delete(id);
    const i = this.letters.findIndex((l) => l.id === id);
    if (i < 0) return;
    const l = lying(id);
    l.px -= Math.random() * 3 - 1.5;
    l.spin = 0.05;
    this.letters[i] = l;
    if (calm()) this.rest();
    else this.wake();
    this.draw();
    return this.drawn.get(id);
  }

  hop() {
    if (calm()) return;
    hop(this.letters);
    this.wake();
  }

  private get unit() {
    return this.jar.clientWidth / JAR.width;
  }

  private spot(x: number, y: number, angle: number, size = 1): Spot {
    const box = this.jar.getBoundingClientRect();
    const u = this.unit;
    return { x: box.left + x * u, y: box.top + y * u, width: WIDE * size * u, angle };
  }

  /** Everything where it would end up, without showing how it gets there. */
  private rest() {
    for (let i = 0, quiet = 0; i < 400 && quiet < QUIET; i++) quiet = step(this.letters).fastest < STILL ? quiet + 1 : 0;
  }

  private draw() {
    const u = this.unit;
    for (const l of this.letters) {
      const e = this.drawn.get(l.id);
      if (!e) continue;
      const on = this.near === l.id;
      const size = (this.sizes.get(l.id) ?? 1) * (on ? 1.16 : 1);
      e.style.transform = `translate(${((l.x - WIDE / 2) * u).toFixed(1)}px, ${((l.y - TALL / 2) * u).toFixed(1)}px) rotate(${l.angle.toFixed(3)}rad) scale(${size.toFixed(3)})`;
      e.style.zIndex = on ? "2" : "1";
      e.style.visibility = l.inside ? "visible" : "hidden";
    }
  }

  private wake() {
    this.quiet = 0;
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private tick = () => {
    this.frame = 0;
    const h = this.hand;
    if (h && (h.dx || h.dy)) {
      const moved = stir(this.letters, h.x, h.y, h.dx, h.dy);
      h.dx = h.dy = 0;
      if (moved > 3) rustle(Math.min(1, moved / 26));
    }
    const { fastest, glass } = step(this.letters);
    if (glass > 4.5) clink(Math.min(1, glass / 12));
    this.point();
    this.draw();
    this.quiet = fastest < STILL ? this.quiet + 1 : 0;
    if (this.quiet < QUIET) this.frame = requestAnimationFrame(this.tick);
  };

  private point() {
    this.near = this.pressed ? this.pressed.id : this.hand ? (nearest(this.letters, this.hand.x, this.hand.y)?.id ?? null) : null;
  }

  private at(e: PointerEvent) {
    const box = this.jar.getBoundingClientRect();
    return { x: (e.clientX - box.left) / this.unit, y: (e.clientY - box.top) / this.unit };
  }

  private letGo() {
    const id = this.pressed?.id;
    this.pressed = null;
    const l = this.letters.find((o) => o.id === id);
    if (l) l.held = false;
    return id;
  }

  private move = (e: PointerEvent) => {
    const { x, y } = this.at(e);
    const h = this.hand;
    this.hand = { x, y, dx: h ? h.dx + x - h.x : 0, dy: h ? h.dy + y - h.y : 0 };
    if (this.pressed && Math.hypot(x - this.pressed.x, y - this.pressed.y) > TAP) this.letGo();
    if (!calm()) return this.wake();
    this.point();
    this.draw();
  };

  private press = (e: PointerEvent) => {
    if (e.button) return;
    const { x, y } = this.at(e);
    this.hand = { x, y, dx: 0, dy: 0 };
    const l = nearest(this.letters, x, y);
    if (l) l.held = true; // it waits for the finger to lift
    this.pressed = { id: l?.id ?? null, x, y };
    this.point();
    this.draw();
  };

  private lift = (e: PointerEvent) => {
    const id = this.letGo();
    if (e.pointerType !== "mouse") this.leave();
    if (id && e.type === "pointerup") this.onPick(id);
  };

  private leave = () => {
    this.letGo();
    this.hand = null;
    this.near = null;
    this.draw();
  };
}
