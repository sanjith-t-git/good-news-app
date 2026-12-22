import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lookOf, PAPERS } from "@/lib/envelopes";
import { lying, nearest, settled, step, stir } from "@/lib/jar";
import { addMoment, changeMoment, FITS, freeLook, inJar, inOrder, longDay, removeMoment, tidy, TEXT_MAX, type Moment } from "@/lib/moments";

const moment = (n: number, day = "2026-12-01"): Moment => ({
  id: `m${n}`, day, text: `Good thing ${n}`, more: "", picture: "cocoa", look: n, at: n,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => moment(i, `2026-${String((i % 12) + 1).padStart(2, "0")}-10`));
const draft = { day: "2026-12-20", text: "Soup with Ana", more: "", picture: "soup" as const };

/** Whether a letter's middle is in the glass, with its corners cut off. */
const inGlass = (l: { x: number; y: number }) =>
  l.x >= 51 && l.x <= 249 && l.y <= 315 && (l.y < 286 || (l.x > 78 && l.x < 222) || Math.hypot(l.x - (l.x < 150 ? 80 : 220), l.y - 286) < 30);

describe("letters in the jar", () => {
  it("come to rest inside the glass, without lying on the same spot", () => {
    for (const n of [1, 5, FITS]) {
      const all = settled(Array.from({ length: n }, (_, i) => String(i)));
      expect(all.every(inGlass)).toBe(true);
      expect(all.every((l) => l.y > 60)).toBe(true);
      for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(34);
    }
  });

  it("stay inside however hard they are pushed", () => {
    const all = settled(Array.from({ length: FITS }, (_, i) => String(i)));
    for (let i = 0; i < 600; i++) {
      stir(all, 150 + 100 * Math.sin(i / 3), 230 + 80 * Math.cos(i / 5), 40 * Math.cos(i / 3), 40 * Math.sin(i / 5));
      step(all);
      expect(all.every((l) => inGlass(l) && l.y > 90)).toBe(true);
    }
  });

  it("move away from a finger, and not from a still one", () => {
    const all = [lying("a", 150, 300), lying("b", 90, 300)];
    expect(stir(all, 150, 300, 0.5, 0)).toBe(0);
    expect(stir(all, 140, 300, 14, 0)).toBeGreaterThan(0);
    step(all);
    expect(all[0].x).toBeGreaterThan(150);
  });

  it("are picked by the nearest one, and not when they are out", () => {
    const all = [lying("a", 100, 300), lying("b", 130, 300)];
    expect(nearest(all, 120, 300)?.id).toBe("b");
    all[1].inside = false;
    expect(nearest(all, 120, 300)?.id).toBe("a");
    expect(nearest(all, 200, 100)).toBeNull();
  });
});

describe("envelopes", () => {
  it("are all different, and always the same for the same number", () => {
    const looks = Array.from({ length: 300 }, (_, i) => JSON.stringify({ ...lookOf(i), size: 1 }));
    expect(new Set(looks.slice(0, 80)).size).toBe(80);
    expect(new Set(looks).size).toBeGreaterThan(280);
    expect(looks[150]).toBe(JSON.stringify({ ...lookOf(150), size: 1 }));
  });

  it("never have a flap that can't be told from the rest", () => {
    for (let i = 0; i < 300; i++) {
      const { paper, flapPaper, lining } = lookOf(i);
      expect(flapPaper).not.toBe(paper);
      expect(PAPERS[lining[0]]).toBeDefined();
    }
  });

  it("go to the first number nobody has", () => {
    expect(freeLook([])).toBe(0);
    expect(freeLook([moment(0), moment(1), moment(3)])).toBe(2);
  });
});

describe("moments", () => {
  it("show the latest first", () => {
    expect(inOrder([moment(1, "2026-12-01"), moment(2, "2026-12-03"), moment(3, "2026-12-03")]).map((m) => m.id)).toEqual(["m3", "m2", "m1"]);
  });

  it("are tidied before they are saved", () => {
    expect(tidy({ ...draft, text: "  \n " }, "2026-12-21")).toBeNull();
    expect(tidy({ ...draft, text: " Soup\nwith  Ana " }, "2026-12-21")?.text).toBe("Soup with Ana");
    expect(tidy({ ...draft, day: "2027-01-05" }, "2026-12-21")?.day).toBe("2026-12-21");
    const long = tidy({ ...draft, text: `${"a".repeat(TEXT_MAX - 1)}🌻` }, "2026-12-21")!.text;
    expect(long).toBe("a".repeat(TEXT_MAX - 1));
  });

  it("say the year once it is another one", () => {
    expect(longDay("2026-12-21", "2026-12-21")).toBe("Monday, December 21");
    expect(longDay("2025-06-01", "2026-12-21")).toBe("Sunday, June 1, 2025");
  });

  it("all fit until the jar is full, and then the latest stay while the rest change by the day", () => {
    expect(inJar(many(FITS), "2026-12-21")).toHaveLength(FITS);
    const all = inOrder(many(90));
    const today = inJar(all, "2026-12-21");
    expect(today).toHaveLength(FITS);
    expect(new Set(today.map((m) => m.id)).size).toBe(FITS);
    expect(today.slice(0, 14)).toEqual(all.slice(0, 14));
    expect(inJar(all, "2026-12-21")).toEqual(today);
    expect(inJar(all, "2026-12-22")).not.toEqual(today);
    expect(inJar(all, "2026-12-21", all[80].id)[0].id).toBe(all[80].id);
  });
});

describe("saving moments", () => {
  const box = new Map<string, string>();
  let full = false;
  const saved = () => JSON.parse(box.get("goody.moments") ?? "[]") as Moment[];
  beforeEach(() => {
    box.clear();
    full = false;
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => box.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error("full");
        box.set(k, v);
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("adds, changes and takes out", () => {
    const one = addMoment(draft)!;
    const two = addMoment({ ...draft, text: "Fixed the bike" })!;
    expect(saved().map((m) => m.look).sort()).toEqual([0, 1]);
    expect(changeMoment(one, { ...draft, text: "Soup with Ana and Leo" })).toBe(true);
    expect(saved().find((m) => m.id === one)).toMatchObject({ text: "Soup with Ana and Leo", look: 0 });
    expect(removeMoment(one)).toBe(true);
    expect(saved().map((m) => m.id)).toEqual([two]);
  });

  it("says so when nothing could be saved, and loses nothing", () => {
    addMoment(draft);
    full = true;
    expect(addMoment({ ...draft, text: "Another" })).toBeNull();
    expect(saved()).toHaveLength(1);
  });

  it("survives a list that is broken", () => {
    box.set("goody.moments", '[{"id":1},null,"x"]');
    expect(addMoment(draft)).not.toBeNull();
    expect(saved()).toHaveLength(1);
    box.set("goody.moments", "{oops");
    expect(addMoment(draft)).not.toBeNull();
  });
});
