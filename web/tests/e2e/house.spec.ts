import { expect, test, type Page } from "@playwright/test";

const view = (page: Page, zoom: "whole" | "close") => expect(page.locator(".climb")).toHaveAttribute("data-zoom", zoom);
/** A month's house, in the one of the two drawings that is in use. */
const month = (page: Page, name: RegExp) => page.locator(".climb > :not([inert])").getByRole("button", { name });
/** Two fingers that move from one distance apart to another. */
async function pinch(page: Page, from: number, to: number, lift = true) {
  const touch = await page.context().newCDPSession(page);
  const box = (await page.locator(".climb").boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const at = (d: number) => [{ x: x - d / 2, y, id: 0 }, { x: x + d / 2, y, id: 1 }];
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(from) });
  for (let i = 1; i <= 8; i++) {
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(from + ((to - from) * i) / 8) });
  }
  const up = () => touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  if (lift) await up();
  return up;
}
async function closer(page: Page) {
  await view(page, "whole");
  await pinch(page, 100, 170);
  await view(page, "close");
}

test("walking into the house, finding a souvenir and reading its story", async ({ page }) => {
  await page.goto("/house");
  await expect(page.getByRole("heading", { level: 1, name: "Your treehouse" })).toBeAttached();
  await expect(page.locator(".house-sign")).toHaveCount(0); // the tree needs no sign, a room has one
  await month(page, /^June: /).click();
  await expect(page.getByRole("heading", { level: 1, name: "June" })).toBeVisible();

  const shelf = page.getByRole("region", { name: "Jun 8–14" });
  await shelf.getByRole("button", { name: /gopher tortoise/ }).click();
  const plaque = page.getByRole("dialog", { name: "Souvenir" });
  await expect(plaque).toContainText("until it was finished on June");
  await plaque.getByRole("link", { name: "Read the story" }).click();
  await expect(page).toHaveURL(/\/story\/217$/);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "June" })).toBeVisible();
  await expect(plaque).toBeHidden();
});

test("other months, the way out, and the phone's back button", async ({ page }) => {
  await page.goto("/house");
  await month(page, /^June: /).click();
  const title = (name: string) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await title("June");
  await expect(page.getByRole("button", { name: "Next month" })).toBeDisabled();
  await page.getByRole("button", { name: "Month before" }).click();
  await title("May");
  await expect(page.locator(".month")).toHaveCount(1);

  // A busy week slides sideways inside its shelf and never widens the page.
  const last = page.getByRole("region", { name: "May 8–14" }).getByRole("button").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Back to the tree" }).click();
  await title("Your treehouse");
  await expect(page.locator(".month")).toHaveCount(0);
  // The house that was just left is the one in view.
  await expect(month(page, /^May: /)).toBeInViewport();
  await month(page, /^April: /).click();
  await title("April");
  await page.goBack();
  await title("Your treehouse");
});

test("a room opened by its address leads back out", async ({ page }) => {
  await page.goto("/house?in=2027-03");
  await expect(page.getByRole("heading", { level: 1, name: "March" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the tree" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your treehouse" })).toBeVisible();
  await expect(month(page, /^March: /)).toBeInViewport();
});

test("on a phone the tree starts at its foot, scrolls up, and has no zoom", async ({ page }) => {
  await page.goto("/house");
  const scroller = page.locator("[data-scroller]");
  const at = () => scroller.evaluate((e) => ({ top: Math.round(e.scrollTop), end: e.scrollHeight - e.clientHeight, screens: e.scrollHeight / e.clientHeight }));
  await expect(month(page, /^January: /)).toBeInViewport({ ratio: 1 });
  const start = await at();
  expect(Math.abs(start.top - start.end)).toBeLessThanOrEqual(1);
  // Closer than all of it at once, and not by much.
  expect(start.screens).toBeGreaterThan(1.15);
  expect(start.screens).toBeLessThan(1.8);
  await expect(page.locator(".tree")).toHaveCount(1);

  for (const [from, to] of [[100, 170], [220, 110]]) await pinch(page, from, to);
  await page.waitForTimeout(300);
  expect((await at()).screens).toBe(start.screens);
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  await expect(page.getByRole("button", { name: "See the whole tree" })).toBeHidden();

  await scroller.evaluate((e) => e.scrollTo(0, 0));
  await expect(month(page, /^June: /)).toBeInViewport({ ratio: 1 });
  // An address from when there was a closer view leads to the same place.
  await page.goto("/house?in=tree");
  await expect(month(page, /^January: /)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "See the whole tree" })).toBeHidden();
});

test("everything in the tree is there and moves as soon as House opens", async ({ page }) => {
  await page.goto("/following");
  // In the very first picture with the tree in it.
  const first = page.evaluate(
    () =>
      new Promise<{ parts: number; seen: number; moving: number }>((done) => {
        const look = () => {
          const tree = document.querySelector<HTMLElement>(".tree");
          if (!tree?.offsetHeight) return void requestAnimationFrame(look);
          const parts = [...tree.querySelectorAll<HTMLElement>(".live")];
          const running = tree.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length;
          done({ parts: parts.length, seen: parts.filter((e) => e.checkVisibility()).length, moving: running });
        };
        look();
      }),
  );
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "House" }).click();
  const { parts, seen, moving } = await first;
  expect(parts).toBeGreaterThan(10);
  expect(seen).toBe(parts);
  // A few of them always stand still.
  const later = await page.locator(".tree").evaluate((e) => e.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
  expect(moving).toBeGreaterThan(parts / 2);
  expect(moving).toBe(later);
});

test("the tree looks like the time on the reader's phone", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 5, 27, 8));
  await page.goto("/house");
  const house = page.locator(".house");
  await expect(house).toHaveAttribute("data-look", "morning");
  await page.clock.setFixedTime(new Date(2027, 5, 27, 22));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(house).toHaveAttribute("data-look", "night");
});

test("a month opens straight from the tree, and closes back onto it", async ({ page }) => {
  await page.goto("/house");
  for (const leave of [() => page.getByRole("button", { name: "Back to the tree" }).click(), () => page.goBack()]) {
    await month(page, /^March: /).click();
    await expect(page.getByRole("heading", { level: 1, name: "March" })).toBeVisible();
      await leave();
    await expect(page.getByRole("heading", { level: 1, name: "Your treehouse" })).toBeVisible();
    await expect(page).toHaveURL(/\/house$/);
    await expect(page.locator(".month")).toHaveCount(0);
    }
});

test("the door swings open before the room comes, and is shut again on the way out", async ({ page }) => {
  await page.goto("/house");
  // Twice, because it has to be shut again.
  for (let i = 0; i < 2; i++) {
    const june = month(page, /^June: /);
    const width = () => june.locator("[data-door]").evaluate((e) => e.getBoundingClientRect().width);
    const shut = await width();
    const swing = page.evaluate(
      () =>
        new Promise<{ narrowest: number; early: boolean }>((done) => {
          const door = document.querySelector(`.tree [data-room$="-06"] [data-door]`)!;
          let [narrowest, early] = [Infinity, false];
          const look = () => {
            const room = document.querySelector(".month");
            if (room) return done({ narrowest, early });
            const moving = door.getAnimations().length > 0;
            early ||= moving;
            narrowest = Math.min(narrowest, door.getBoundingClientRect().width);
            requestAnimationFrame(look);
          };
          look();
        }),
    );
    await june.click();
    expect(await june.evaluate((e) => getComputedStyle(e).outlineStyle).catch(() => "none")).toBe("none");
    const seen = await swing;
    expect(seen.early).toBe(true);
    expect(seen.narrowest).toBeLessThan(shut * 0.4);
    await expect(page.getByRole("heading", { level: 1, name: "June" })).toBeVisible();
    await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Back to the tree" }).click();
    await expect(page.locator(".month")).toHaveCount(0);
    expect(await width()).toBeCloseTo(shut, 1);
  }
});

test("a door that is still swinging doesn't call the reader back from another page", async ({ page }) => {
  await page.goto("/house");
  await month(page, /^June: /).click();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Following" }).click();
  await page.waitForTimeout(700);
  await expect(page).toHaveURL(/\/following$/);
});

test("a room opens and closes over a tree that stays exactly where it is", async ({ page }) => {
  await page.goto("/house");
  await expect(page.locator(".tree-near")).toBeVisible();
  await page.evaluate(() => Object.assign(document.querySelector(".tree-near")!, { same: true }));
  const watch = () =>
    page.evaluate(
      () =>
        new Promise<{ name: string; seen: number[]; tops: number[]; most: number; same: boolean }>((done) => {
          const [seen, tops]: number[][] = [[], []];
          let name = "";
          let most = 0;
          const tree = () => document.querySelector<HTMLElement & { same?: boolean }>(".tree-near")!;
          const look = () => {
            const room = document.querySelector<HTMLElement>(".month[data-move]");
            if (room) {
              const now = getComputedStyle(room);
              name = now.animationName;
              seen.push(Number(now.opacity));
              tops.push(tree().getBoundingClientRect().top);
              most = Math.max(most, new DOMMatrix(now.transform).a);
            } else if (seen.length) return done({ name, seen, tops, most, same: tree().same === true });
            requestAnimationFrame(look);
          };
          look();
        }),
    );
  for (const [button, animation, way] of [[/^June: /, "room-open", 1], ["Back to the tree", "room-close", -1]] as const) {
    const [move] = await Promise.all([watch(), (typeof button === "string" ? page.getByRole("button", { name: button }) : month(page, button)).click()]);
    expect(move.name).toBe(animation);
    expect(move.seen.length).toBeGreaterThan(5);
    for (let i = 1; i < move.seen.length; i++) expect((move.seen[i] - move.seen[i - 1]) * way).toBeGreaterThanOrEqual(0);
    expect(new Set(move.tops).size).toBe(1);
    expect(move.most).toBeLessThanOrEqual(1);
    expect(move.same).toBe(true);
  }
});

test("a keepsake stays in front of the room until it has slid away", async ({ page }) => {
  await page.goto("/house?in=2027-06");
  const panel = page.getByRole("dialog");
  const top = () => panel.evaluate((e) => e.getBoundingClientRect().top);
  const thing = page.locator(".month .thing").first();
  // Where the panel is in every frame, and whether it is still in front of everything.
  const leave = async (how: () => Promise<unknown>) => {
    await thing.click();
    await expect(panel).toBeVisible();
    await page.waitForTimeout(500);
    const start = await top();
    await page.evaluate(() => {
      const d = document.querySelector("dialog[open]")!;
      const seen: number[] = [];
      Object.assign(window, { seen });
      const look = () => {
        if (!(d as HTMLDialogElement).open) return;
        const { top } = d.getBoundingClientRect();
        // Off the screen there is nothing to be in front of.
        if (top < innerHeight - 4 && !d.contains(document.elementFromPoint(innerWidth / 2, top + 3))) return;
        seen.push(top);
        requestAnimationFrame(look);
      };
      look();
    });
    await how();
    await expect(panel).toBeHidden();
    const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1] - 0.5);
    expect(seen.at(-1)! - start).toBeGreaterThan(150);
  };
  await leave(() => panel.getByRole("button", { name: "Close" }).click());
  await leave(() => page.mouse.click(200, 40));
  await leave(() => page.keyboard.press("Escape"));
  await leave(async () => {
    const y = (await top()) + 14;
    await page.mouse.move(100, y);
    await page.mouse.down();
    await page.mouse.move(100, y + 60, { steps: 4 });
    await page.mouse.move(100, y + 130, { steps: 4 });
    await page.mouse.up();
  });
  // And it opens again in its place.
  await thing.click();
  await page.waitForTimeout(500);
  expect(await top()).toBeGreaterThan(0);
  await expect(panel.getByRole("link", { name: "Read the story" })).toBeInViewport();
});

test("a completed story can be kept, and then stands in this month's room", async ({ page }) => {
  await page.goto("/story/124");
  await expect(page.getByText("Story completed").first()).toBeVisible();
  const keep = page.getByRole("button", { name: /^(Keep|Kept)( in treehouse)?: Town library/ }).first();
  await keep.click();
  await expect(keep).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "House" }).click();
  await month(page, /: 1 kept$/).click();
  await page.getByRole("button", { name: /Town library opens reading room number 25/ }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Read the story" })).toHaveAttribute("href", "/story/124");
});

test("a new year starts a new tree, and the ones before it stay in the archive", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2028, 1, 3, 12));
  await page.addInitScript(() => {
    localStorage.setItem("goody.kept", JSON.stringify([{ id: 1, day: "2028-02-02" }, { id: 124, day: "2027-03-09" }, { id: 2, day: "2026-12-24" }]));
  });
  await page.goto("/house");
  const title = (name: string) => expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  const houses = page.locator(".climb > :not([inert]) [data-room]");
  await title("2028");
  await expect(houses).toHaveCount(2);
  await expect(page.getByText("March comes next").first()).toBeAttached();
  await expect(page.getByRole("button", { name: "Next year" })).toBeDisabled();
  await page.getByRole("button", { name: "Year before" }).click();
  await title("2027");
  await expect(houses).toHaveCount(12);
  await expect(page.getByText("comes next")).toHaveCount(0);
  await expect(page.getByText("1 kept", { exact: true })).toBeVisible();

  // A room of the archive leads back out to its own tree.
  await month(page, /^March: 1 kept/).click();
  await title("March 2027");
  await page.getByRole("button", { name: "Back to the tree" }).click();
  await title("2027");
  await page.getByRole("button", { name: "Year before" }).click();
  await title("2026");
  await expect(houses).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Year before" })).toBeDisabled();
  await page.goBack();
  await title("2027");
  await page.goto("/house?in=2026-12");
  await title("December 2026");
  await page.getByRole("button", { name: "Back to the tree" }).click();
  await title("2026");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test.describe("taking a kept story out", () => {
  const today = () => {
    const d = new Date();
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  };
  const kept = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("goody.kept") ?? "[]") as { id: number }[]).map((k) => k.id));
  const things = (page: Page) => page.locator(".month .thing");
  /** This month's room, with two stories in it. */
  async function room(page: Page) {
    await page.addInitScript((day) => {
      if (!localStorage.getItem("goody.kept")) localStorage.setItem("goody.kept", JSON.stringify([{ id: 124, day }, { id: 129, day }]));
    }, today());
    await page.goto(`/house?in=${today().slice(0, 7)}`);
    await expect(things(page)).toHaveCount(2);
  }
  /** A finger that goes down, perhaps moves, and is lifted again. */
  async function hold(page: Page, ms: number, by = 0) {
    const touch = await page.context().newCDPSession(page);
    const box = (await things(page).first().boundingBox())!;
    const at = (d: number) => [{ x: box.x + box.width / 2 + d, y: box.y + box.height - 20 }];
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
    if (by) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(by) });
    await page.waitForTimeout(ms);
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  test("from its panel, after a question", async ({ page }) => {
    await room(page);
    const first = Number(await things(page).first().getAttribute("data-story"));
    const panel = page.getByRole("dialog", { name: "Keepsake" });
    await things(page).first().click();
    await panel.getByRole("button", { name: "Remove from treehouse" }).dblclick(); // changes nothing
    await expect(panel.getByRole("link", { name: "Read the story" })).toBeVisible();
    expect(await kept(page)).toHaveLength(2);
    await panel.getByRole("button", { name: "Remove from treehouse" }).click();
    await expect(panel).toContainText("Remove this story from your treehouse?");
    await panel.getByRole("button", { name: "Yes, remove it" }).click();
    await expect(things(page)).toHaveCount(1);
    expect(await kept(page)).not.toContain(first);
    await expect(page.locator(".house-sign")).toContainText("1 kept");
    // The last one goes too, and the reader is still in the room.
    await things(page).first().click();
    await panel.getByRole("button", { name: "Remove from treehouse" }).click();
    await panel.getByRole("button", { name: "Yes, remove it" }).click();
    await expect(things(page)).toHaveCount(0);
    await expect(page.locator(".house-sign")).toContainText("Stories you keep go on a shelf here");
    expect(await kept(page)).toEqual([]);
  });

  test("holding a finger on it opens the same panel as a tap", async ({ page }) => {
    await room(page);
    const panel = page.getByRole("dialog", { name: "Keepsake" });
    await hold(page, 900);
    await expect(panel.getByRole("link", { name: "Read the story" })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Remove from treehouse" })).toBeVisible();
    await page.waitForTimeout(500);
    await expect(panel).toBeVisible(); // lifting the finger didn't close it
  });

  test("pushing the shelf along opens nothing", async ({ page }) => {
    await room(page);
    await hold(page, 900, 40);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test("things on the shelves rock when the mouse brushes past, and stand still again", async ({ page }) => {
  await page.goto("/house?in=2027-06");
  const thing = page.locator(".thing").first();
  await expect(thing).toBeVisible();
  const lean = () => thing.locator("> *").evaluate((el) => (el as HTMLElement).style.transform);
  expect(await lean()).toBe("");
  const box = (await thing.boundingBox())!;
  await page.mouse.move(box.x + 4, box.y + box.height * 0.7);
  await page.mouse.move(box.x + box.width - 4, box.y + box.height * 0.7, { steps: 6 });
  await expect.poll(lean).toMatch(/rotate/);
  await expect.poll(lean, { timeout: 6000 }).toBe("");
});

test.describe("the zoom, on a wide screen", () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test("the whole tree is in view, and only a pinch comes closer", async ({ page }) => {
    await page.goto("/house");
    await view(page, "whole");
    const box = (await page.locator(".climb").boundingBox())!;
    const tree = (await page.locator(".tree-far").boundingBox())!;
    expect(tree.height).toBeCloseTo(box.height, 0);

    for (const [x, y] of [[8, 0.36], [box.width - 8, 0.6], [box.width / 2, 0.02], [box.width / 2, 0.97]]) {
      await page.mouse.click(box.x + x, box.y + box.height * y);
      await page.mouse.dblclick(box.x + x, box.y + box.height * y);
    }
    await page.waitForTimeout(400);
    await view(page, "whole");
    await expect(page).toHaveURL(/\/house$/);

    await closer(page);
    await page.getByRole("button", { name: "See the whole tree" }).click();
    await view(page, "whole");
    await expect(page).toHaveURL(/\/house$/);
  });

  test("a pinch moves between the two views and never stops in between", async ({ page }) => {
    await page.goto("/house");
    await view(page, "whole");
    const width = () => page.locator(".tree-near").evaluate((e) => e.getBoundingClientRect().width);
    const close = (await page.locator(".climb").boundingBox())!.width;

    await pinch(page, 100, 150);
    await view(page, "close");
    expect(await width()).toBeCloseTo(close, 0);
    await expect(page).toHaveURL(/in=tree$/);

    // Spreading the fingers further doesn't come any closer.
    await pinch(page, 80, 330);
    await view(page, "close");
    expect(await width()).toBeCloseTo(close, 0);
    expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);

    await pinch(page, 220, 130);
    await view(page, "whole");
    await expect(page).toHaveURL(/\/house$/);

    // Too small to mean anything.
    await pinch(page, 100, 108);
    await view(page, "whole");
    await expect(page).toHaveURL(/\/house$/);
  });

  test("a pinch is one movement that doesn't wait for the fingers to be lifted", async ({ page }) => {
    await page.goto("/house");
    await view(page, "whole");
    // How big the tree is, picture by picture, until it has arrived.
    const sizes = page.evaluate(
      () =>
        new Promise<number[]>((done) => {
          const [box, far] = [".climb", ".tree-far"].map((q) => document.querySelector(q)!);
          const all: number[] = [];
          const look = () => {
            if (box.getAttribute("data-zoom") === "moving") all.push(far.getBoundingClientRect().height);
            if (box.getAttribute("data-zoom") === "close") done(all);
            else requestAnimationFrame(look);
          };
          look();
        }),
    );
    await pinch(page, 100, 140, false); // the fingers stay on the screen
    await view(page, "close");
    const all = await sizes;
    const grown = all.slice(1).map((s, i) => s - all[i]);
    const middle = grown.slice(2, Math.floor(grown.length * 0.8));
    expect(middle.length).toBeGreaterThan(5);
    expect(Math.min(...middle)).toBeGreaterThan(0);
  });

  test("the button back slides into place with the zoom, and the tree has no sign", async ({ page }) => {
    await page.goto("/house");
    await view(page, "whole");
    const button = page.getByRole("button", { name: "See the whole tree" });
    await expect(button).toBeHidden();
    await expect(page.locator(".house-sign")).toHaveCount(0);
    const up = await pinch(page, 100, 140, false);
    // It is there before the camera has arrived.
    await expect(button).toBeVisible();
    await expect(page.locator(".climb")).toHaveAttribute("data-zoom", "moving");
    await up();
    await view(page, "close");
    await expect(page.locator(".house-sign")).toHaveCount(0);
    await button.click();
    await view(page, "whole");
    await expect(button).toBeHidden();
  });

  test("coming closer never shows the whole tree again on the way", async ({ page }) => {
    await page.goto("/house");
    await view(page, "whole");
    // The height at which the tree is seen, picture by picture, for as long as the close drawing isn't fully there.
    const seen = page.evaluate(
      () =>
        new Promise<number[]>((done) => {
          const [far, near] = [".tree-far", ".tree-near"].map((q) => document.querySelector(q)!);
          const heights: number[] = [];
          const look = () => {
            const there = Number(getComputedStyle(near).opacity) === 1;
            heights.push((there ? near : far).getBoundingClientRect().height);
            if (there && !near.getAnimations().length) done(heights);
            else requestAnimationFrame(look);
          };
          look();
        }),
    );
    await pinch(page, 100, 140);
    const heights = await seen;
    expect(heights.length).toBeGreaterThan(5);
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1] - 1);
  });

  test("one drawing is seen while the view moves, and the other takes over in the same spot", async ({ page }) => {
    await page.goto("/house");
    await view(page, "whole");
    // Holds the move at its very end, where the close drawing comes in, and measures both.
    const swap = page.evaluate(
      () =>
        new Promise<{ top: number; height: number }[]>((found) => {
          const [far, near] = [".tree-far", ".tree-near"].map((q) => document.querySelector(q)!);
          const look = () => {
            const move = far.getAnimations()[0];
            if (!move) return void requestAnimationFrame(look);
            move.pause();
            move.currentTime = Number(move.effect!.getComputedTiming().duration);
            found([far, near].map((e) => e.getBoundingClientRect()).map(({ top, height }) => ({ top, height })));
            move.play();
          };
          look();
        }),
    );
    const up = await pinch(page, 100, 140, false);
    await expect(page.locator(".climb")).toHaveAttribute("data-zoom", "moving");
    const shown = (q: string) => page.locator(q).evaluate((e) => Number(getComputedStyle(e).opacity));
    expect(await shown(".tree-near")).toBeLessThan(0.01);
    expect(await shown(".tree-far")).toBe(1);
    await up();
    const [far, near] = await swap;
    expect(far.top).toBeCloseTo(near.top, 0);
    expect(far.height).toBeCloseTo(near.height, 0);
    await view(page, "close");
    await expect.poll(() => shown(".tree-near")).toBe(1);
  });

  test("one tap on the back button is enough, however often the reader has pinched", async ({ page }) => {
    await page.goto("/house");
    await view(page, "whole");
    for (let i = 0; i < 3; i++) {
      await pinch(page, 100, 170);
      await pinch(page, 100, 170);
      await page.getByRole("button", { name: "See the whole tree" }).click();
      await view(page, "whole");
      await expect(page).toHaveURL(/\/house$/);
    }
    // In and straight out again ends at the whole tree.
    await pinch(page, 100, 170);
    await pinch(page, 220, 110);
    await view(page, "whole");
    await expect(page).toHaveURL(/\/house$/);
  });

  test("a pinch has its own damp sound, one for each way", async ({ page }) => {
    await page.addInitScript(() => {
      const make = BaseAudioContext.prototype.createBiquadFilter;
      const heard: BiquadFilterNode[] = [];
      BaseAudioContext.prototype.createBiquadFilter = function () {
        const filter = make.call(this);
        heard.push(filter);
        return filter;
      };
      Object.assign(window, { heard: () => heard.map((f) => Math.round(f.frequency.value)) });
    });
    const heard = () => page.evaluate(() => (window as unknown as { heard: () => number[] }).heard());
    await page.goto("/house");
    await view(page, "whole");
    await closer(page);
    await expect.poll(heard).toEqual([1000]);
    await pinch(page, 220, 110);
    await view(page, "whole");
    await expect.poll(heard).toEqual([1000, 1000]);
    await pinch(page, 100, 170);
    await view(page, "close");
    await expect.poll(heard).toEqual([1000, 1000, 1000]);
    // A pinch that changes nothing makes no sound.
    await pinch(page, 100, 170);
    await pinch(page, 110, 106);
    await view(page, "close");
    expect(await heard()).toEqual([1000, 1000, 1000]);
  });
});
