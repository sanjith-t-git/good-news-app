import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lookOf, PAPERS } from "@/lib/envelopes";
import { carry, fit, IN_HAND, lying, nearest, RUFFLE, settled, step, stir, toss, type Lying } from "@/lib/jar";
import {
  addMoment, changeMoment, FITS, freeLook, inJar, inOrder, longDay, movedIn, putMomentsAway, removeMoment, takeOver, tidy, TEXT_MAX, type Moment,
} from "@/lib/moments";
import { crossOffMoments, momentsOwner, unsentMoments } from "@/lib/moments-outbox";

const moment = (n: number, day = "2026-12-01"): Moment => ({
  id: `m${n}`, day, text: `Good thing ${n}`, more: "", picture: "cocoa", look: n, at: n,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => moment(i, `2026-${String((i % 12) + 1).padStart(2, "0")}-10`));
const draft = { day: "2026-12-20", text: "Soup with Ana", more: "", picture: "soup" as const };

/** The middle of the white outline of the glass, down one side and round its lower corner. It is 6 wide. */
const OUTLINE = Array.from({ length: 41 }, (_, i) => i / 40).map((t) => ({ x: 26 + 40 * t * t, y: 334 - 40 * (1 - t) * (1 - t) }));

/** Whether a letter is in the glass with all four corners, without touching the white outline. */
const inGlass = (l: Lying) => {
  const size = l.size * (l.held ? IN_HAND : 1);
  return [[-28, -18], [28, -18], [28, 18], [-28, 18]].every(([a, b]) => {
    const x = l.x + (a * Math.cos(l.angle) - b * Math.sin(l.angle)) * size;
    const y = l.y + (a * Math.sin(l.angle) + b * Math.cos(l.angle)) * size;
    const side = Math.min(x, 300 - x);
    return side > 29 && y > 62 && y < 331 && OUTLINE.every((o) => Math.hypot(side - o.x, y - o.y) > 3 && !(side < o.x && y > o.y));
  });
};
const letters = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i), size: lookOf(i).size }));

describe("letters in the jar", () => {
  it("come to rest inside the glass, without lying on the same spot", () => {
    for (const n of [1, 5, FITS]) {
      const all = settled(letters(n));
      expect(all.every(inGlass)).toBe(true);
      expect(all.every((l) => l.y > 60)).toBe(true);
      for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(34);
    }
  });

  it("stay inside however hard they are pushed", () => {
    const all = settled(letters(FITS));
    for (let i = 0; i < 600; i++) {
      stir(all, 150 + 100 * Math.sin(i / 3), 230 + 80 * Math.cos(i / 5), 40 * Math.cos(i / 3), 40 * Math.sin(i / 5));
      step(all);
      expect(all.every((l) => inGlass(l))).toBe(true);
    }
  });

  it("lie almost flat on the bottom", () => {
    const one = [{ ...lying("a"), angle: 0.6 }];
    for (let i = 0; i < 300; i++) step(one);
    expect(Math.abs(one[0].angle)).toBeLessThan(0.05);
    expect(one[0].y).toBeGreaterThan(310);
  });

  it("have room for growing a little under a hand", () => {
    for (const l of settled(letters(FITS))) {
      const grown = { ...l, held: true };
      fit(grown);
      expect(inGlass(grown)).toBe(true);
      expect(Math.hypot(grown.x - l.x, grown.y - l.y)).toBeLessThan(9);
    }
  });

  it("move away from a finger, and not from a still one", () => {
    const all = [lying("a", 150, 300), lying("b", 90, 300)];
    expect(stir(all, 150, 300, 0.5, 0)).toBe(0);
    expect(stir(all, 140, 300, 14, 0)).toBeGreaterThan(0);
    step(all);
    expect(all[0].x).toBeGreaterThan(150);
  });

  it("stay close to where they were when a mouse only crosses them", () => {
    for (const n of [3, 12, FITS]) {
      const all = settled(letters(n));
      const before = all.map((l) => ({ x: l.x, y: l.y }));
      let farthest = 0;
      for (let i = 0; i <= 20; i++) {
        stir(all, 40 + i * 11, 290, 11, 0, RUFFLE);
        step(all);
        all.forEach((l, j) => (farthest = Math.max(farthest, Math.hypot(l.x - before[j].x, l.y - before[j].y))));
      }
      expect(farthest).toBeGreaterThan(1);
      expect(farthest).toBeLessThan(24); // a letter is 56 wide
    }
  });

  it("follow a hand that carries one, which can't be pulled through the glass or push others out", () => {
    const all = settled(letters(FITS));
    const one = all[3];
    one.held = true;
    for (let i = 0; i < 500; i++) {
      carry(one, 150 + 260 * Math.sin(i / 9), 220 + 260 * Math.cos(i / 13));
      step(all);
      expect(all.every((l) => inGlass(l))).toBe(true);
    }
    for (let i = 0; i < 40; i++) {
      carry(one, 150, 95);
      step(all);
    }
    expect(Math.hypot(one.x - 150, one.y - 95)).toBeLessThan(1);
    toss(one, 300, 0);
    step(all);
    expect(one.x).toBeGreaterThan(155);
    for (let i = 0; i < 300; i++) step(all);
    expect(one.y).toBeGreaterThan(125); // on top of the others, in a full jar
    expect(all.every(inGlass)).toBe(true);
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
      removeItem: (k: string) => box.delete(k),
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

  it("leaves out what a database can't store", () => {
    expect(tidy({ ...draft, text: "a\u0000b \ud83d c \ud83e\udd63" })!.text).toBe("a b c \ud83e\udd63");
  });

  describe("in an account", () => {
    const texts = () => saved().map((m) => m.text).sort();
    const unsent = () => Object.values(unsentMoments());

    it("notes nothing before the letters moved in, and every change after that", () => {
      const one = addMoment(draft)!;
      expect(unsent()).toEqual([]);
      movedIn("ada", saved());
      expect(unsent()).toEqual([]);
      const two = addMoment({ ...draft, text: "Two" })!;
      changeMoment(one, { ...draft, text: "One" });
      expect(unsent()).toMatchObject([{ id: two, text: "Two" }, { id: one, text: "One" }]);
      removeMoment(two);
      expect(unsentMoments()[two]).toEqual({ id: two, gone: true, at: expect.any(Number) });
    });

    it("notes what changed while the letters were on their way", () => {
      const [a, b, c] = ["a", "b", "c"].map((text) => addMoment({ ...draft, text })!);
      const sent = saved();
      changeMoment(a, { ...draft, text: "a2" });
      removeMoment(b);
      const d = addMoment({ ...draft, text: "d" })!;
      movedIn("ada", sent);
      expect(Object.keys(unsentMoments()).sort()).toEqual([a, b, d].sort());
      expect(unsentMoments()[c]).toBeUndefined();
    });

    it("keeps what changed again after it was sent", () => {
      movedIn("ada", []);
      const one = addMoment(draft)!;
      const sent = unsent();
      changeMoment(one, { ...draft, text: "Again" });
      crossOffMoments(sent);
      expect(unsent()).toMatchObject([{ text: "Again" }]);
      crossOffMoments(unsent());
      expect(unsent()).toEqual([]);
    });

    it("gives every change a later time, also after a device whose clock runs ahead", () => {
      movedIn("ada", []);
      const at = Date.now() + 3_600_000;
      takeOver([{ ...moment(1), at }]);
      changeMoment("m1", { ...draft, text: "Mine" });
      expect(unsentMoments().m1.at).toBe(at + 1);
      removeMoment("m1");
      expect(unsentMoments().m1.at).toBe(at + 2);
    });

    it("shows the account's letters with unsent changes on top", () => {
      movedIn("ada", []);
      takeOver([moment(1), moment(2), moment(3)]);
      addMoment({ ...draft, text: "New" });
      changeMoment("m1", { ...draft, text: "Changed" });
      removeMoment("m2");
      takeOver([moment(1), moment(2), moment(4)]);
      expect(texts()).toEqual(["Changed", "Good thing 4", "New"]);
    });

    it("keeps envelopes different when two devices picked the same, and the same on both", () => {
      const both = [moment(1), { ...moment(2), look: 1 }, { ...moment(3), look: 0 }, { ...moment(4), look: 1 }];
      const looks = [both, [...both].reverse()].map((account) => {
        box.clear();
        movedIn("ada", []);
        takeOver(account);
        expect(unsent().map((m) => m.id).sort()).toEqual(["m2", "m4"]);
        return Object.fromEntries(saved().map((m) => [m.id, m.look]));
      });
      expect(looks[0]).toEqual({ m1: 1, m2: 2, m3: 0, m4: 3 });
      expect(looks[1]).toEqual(looks[0]);
      crossOffMoments(unsent());
      takeOver(saved());
      expect(unsent()).toEqual([]);
    });

    it("never shows a letter the account won't get", () => {
      movedIn("ada", []);
      const one = addMoment(draft)!;
      crossOffMoments(unsent());
      full = true;
      expect(addMoment({ ...draft, text: "Lost?" })).toBeNull();
      expect(changeMoment(one, { ...draft, text: "Lost?" })).toBe(false);
      expect(removeMoment(one)).toBe(false);
      full = false;
      expect(texts()).toEqual([draft.text]);
      expect(unsent()).toEqual([]);
    });

    it("keeps a change to a letter that was taken out elsewhere meanwhile", () => {
      movedIn("ada", []);
      expect(changeMoment("m9", { ...draft, text: "Still here" })).toBe(true);
      expect(saved()).toMatchObject([{ id: "m9", text: "Still here" }]);
      expect(unsent()).toMatchObject([{ id: "m9", text: "Still here" }]);
    });

    it("clears the device, and sets aside what wasn't sent for its own reader only", () => {
      movedIn("ada", []);
      addMoment({ ...draft, text: "Unsent" });
      putMomentsAway();
      expect(saved()).toEqual([]);
      expect(momentsOwner()).toBeNull();
      movedIn("ben", []);
      expect(unsent()).toEqual([]);
      putMomentsAway();
      movedIn("ada", []);
      expect(unsent()).toMatchObject([{ text: "Unsent" }]);
      putMomentsAway(true);
      expect([...box.values()].join()).not.toContain("Unsent");
    });

    it("leaves letters alone that are not in an account", () => {
      addMoment(draft);
      putMomentsAway();
      expect(saved()).toHaveLength(1);
    });
  });
});
