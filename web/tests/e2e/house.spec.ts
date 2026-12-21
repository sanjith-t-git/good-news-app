import { expect, test, type Page } from "@playwright/test";

const view = (page: Page, zoom: "whole" | "close") => expect(page.locator(".climb")).toHaveAttribute("data-zoom", zoom);
async function closer(page: Page) {
  await page.getByRole("button", { name: "Look closer at your rooms" }).click();
  await view(page, "close");
}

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
  if (lift) await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test("walking into the house, finding a souvenir and reading its story", async ({ page }) => {
  await page.goto("/house");
  await expect(page.getByRole("heading", { level: 1, name: "Your treehouse" })).toBeVisible();
  await closer(page);
  await page.getByRole("button", { name: /^June: / }).click();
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
  await closer(page);
  await page.getByRole("button", { name: /^June: / }).click();
  const title = (name: string) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await title("June");
  await expect(page.getByRole("button", { name: "Next month" })).toBeDisabled();
  await page.getByRole("button", { name: "Month before" }).click();
  await title("May");
  await expect(page.locator(".place")).toHaveCount(1);

  // A busy week slides sideways inside its shelf and never widens the page.
  const last = page.getByRole("region", { name: "May 8–14" }).getByRole("button").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Back to the tree" }).click();
  await title("Your treehouse");
  await expect(page.locator(".place")).toHaveCount(1);
  // The house that was just left is the one in view.
  await expect(page.getByRole("button", { name: /^May: / })).toBeInViewport();
  await page.getByRole("button", { name: /^April: / }).click();
  await title("April");
  await page.goBack();
  await title("Your treehouse");
});

test("a room opened by its address leads back out", async ({ page }) => {
  await page.goto("/house?in=2027-03");
  await expect(page.getByRole("heading", { level: 1, name: "March" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the tree" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your treehouse" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^March: / })).toBeInViewport();
});

test("the whole tree is in view, and a tap goes to the close view at that spot", async ({ page }) => {
  await page.goto("/house");
  await view(page, "whole");
  const box = (await page.locator(".climb").boundingBox())!;
  const tree = (await page.locator(".tree-far").boundingBox())!;
  expect(tree.height).toBeCloseTo(box.height, 0);

  // A tap anywhere only comes closer. It never opens a door or a room.
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.36);
  expect(await page.evaluate(() => document.getAnimations().some((a) => (a.effect as KeyframeEffect).target?.hasAttribute("data-door")))).toBe(false);
  await view(page, "close");
  await expect(page.getByRole("button", { name: /^June: / })).toBeInViewport();
  await expect(page.getByRole("button", { name: /^January: / })).not.toBeInViewport();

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

test("both drawings follow one camera while the fingers are down", async ({ page }) => {
  await page.goto("/house");
  await view(page, "whole");
  await pinch(page, 100, 150, false);
  await expect(page.locator(".climb")).toHaveAttribute("data-zoom", "moving");
  const [far, near] = await page.evaluate(() =>
    [".tree-far", ".tree-near"].map((q) => {
      const { top, height } = document.querySelector(q)!.getBoundingClientRect();
      return { top, height };
    }),
  );
  expect(far.top).toBeCloseTo(near.top, 0);
  expect(far.height).toBeCloseTo(near.height, 0);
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

test("a pinch has its own damp sound, one for each way, and a tap ticks", async ({ page }) => {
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
  await expect.poll(heard).toEqual([2400]);
  await pinch(page, 220, 110);
  await view(page, "whole");
  await expect.poll(heard).toEqual([2400, 1000]);
  await pinch(page, 100, 170);
  await view(page, "close");
  await expect.poll(heard).toEqual([2400, 1000, 1000]);
  // A pinch that changes nothing makes no sound.
  await pinch(page, 100, 170);
  await pinch(page, 110, 106);
  await view(page, "close");
  expect(await heard()).toEqual([2400, 1000, 1000]);
});

test("the tree doesn't come back for a moment once the reader is in a room", async ({ page }) => {
  await page.goto("/house");
  await closer(page);
  const watch = () =>
    page.evaluate(
      () =>
        new Promise<{ name: string; seen: number[] }>((done) => {
          const seen: number[] = [];
          let name = "";
          const look = () => {
            const leaving = document.querySelector<HTMLElement>('.place[data-move^="from-"]');
            if (leaving) {
              name = getComputedStyle(leaving).animationName;
              seen.push(Number(getComputedStyle(leaving).opacity));
            } else if (seen.length) return done({ name, seen });
            requestAnimationFrame(look);
          };
          look();
        }),
    );
  for (const [button, animation] of [[/^June: /, "walk-up"], ["Back to the tree", "shrink-away"]] as const) {
    const [move] = await Promise.all([watch(), page.getByRole("button", { name: button }).click()]);
    expect(move.name).toBe(animation);
    expect(move.seen.length).toBeGreaterThan(5);
    for (let i = 1; i < move.seen.length; i++) expect(move.seen[i]).toBeLessThanOrEqual(move.seen[i - 1]);
  }
});

test("a completed story can be kept, and then stands in this month's room", async ({ page }) => {
  await page.goto("/story/124");
  await expect(page.getByText("Story completed").first()).toBeVisible();
  const keep = page.getByRole("button", { name: /^Keep in your treehouse: Town library/ }).first();
  await keep.click();
  await expect(keep).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "House" }).click();
  await closer(page);
  await page.getByRole("button", { name: /: 1 kept$/ }).click();
  await page.getByRole("button", { name: /Town library opens reading room number 25/ }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Read the story" })).toHaveAttribute("href", "/story/124");
});
