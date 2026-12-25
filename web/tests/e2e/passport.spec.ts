import { expect, test, type Page } from "@playwright/test";

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("goody.stamps") ?? "[]") as { country: string; story: number }[]);
const openPage = (page: Page) => page.locator(".book-leaf:not([inert])");
const next = (page: Page) => page.getByRole("button", { name: "Next page" });

/** On a phone the way there is in the treehouse. */
async function toPassport(page: Page) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "House" }).click();
  await page.getByRole("link", { name: "Your passport" }).click();
}

/** Puts stamps on the device before the site opens. */
const withStamps = (page: Page, list: [country: string, story: number][]) =>
  page.addInitScript((some) => {
    if (localStorage.getItem("goody.stamps")) return;
    const at = Date.parse("2026-12-10T18:00:00Z");
    localStorage.setItem("goody.stamps", JSON.stringify(some.map(([country, story], i) => ({ country, story, at: at + i * 1000 }))));
  }, list);

test("staying on a story stamps its country once, and a quick look doesn't", async ({ page }) => {
  await page.goto("/story/2");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Village clinic");
  await page.waitForTimeout(1500);
  expect(await saved(page)).toEqual([]);
  await expect(page.getByText("Kenya is in your passport")).toBeVisible({ timeout: 8000 });
  await expect(page.getByText("Your very first stamp.")).toBeVisible();
  expect(await saved(page)).toMatchObject([{ country: "KE", story: 2 }]);

  // The message leads to the page with the new stamp, which leads back to the story.
  await page.getByRole("link", { name: "Kenya is in your passport" }).click();
  await expect(page).toHaveURL(/\/passport$/);
  await expect(openPage(page).getByRole("heading", { name: "Africa" })).toBeVisible();
  await expect(openPage(page).getByText("1 of 54 countries")).toBeVisible();
  await openPage(page).getByRole("link", { name: /Village clinic/ }).click();
  await expect(page).toHaveURL(/\/story\/2$/);

  // The same country again changes nothing.
  await page.waitForTimeout(5000);
  await expect(page.getByText("Kenya is in your passport")).toBeHidden();
  expect(await saved(page)).toHaveLength(1);
});

test("leaving early gives no stamp", async ({ page }) => {
  await page.goto("/story/2");
  await page.waitForTimeout(1500);
  await toPassport(page);
  await expect(page.getByText("Read a story from anywhere to get your first stamp")).toBeVisible();
  await page.waitForTimeout(4000);
  expect(await saved(page)).toEqual([]);
});

test("the book turns with its buttons, a page for each continent", async ({ page }) => {
  await withStamps(page, [["KE", 2], ["GH", 1], ["EG", 3], ["ML", 4], ["TD", 2], ["CR", 1]]);
  await page.goto("/passport");
  await expect(openPage(page).getByText("6 countries on 2 continents")).toBeVisible();
  await expect(page.getByRole("button", { name: "Page before" })).toBeDisabled();
  await page.getByRole("button", { name: "Open your passport" }).click();
  await expect(openPage(page).getByRole("heading", { name: "Africa" })).toBeVisible();
  // Tapping faster than a page turns still counts every tap.
  for (let i = 0; i < 3; i++) await next(page).click();
  await expect(openPage(page).getByRole("heading", { name: "North America" })).toBeVisible();
  await next(page).click();
  await next(page).click();
  await expect(openPage(page).getByRole("heading", { name: "Oceania" })).toBeVisible();
  await expect(next(page)).toBeDisabled();
  await openPage(page).getByRole("link", { name: "Find a story from Oceania" }).click();
  await expect(page).toHaveURL(/place=oceania/);
  // It is still open there.
  await toPassport(page);
  await expect(openPage(page).getByRole("heading", { name: "Oceania" })).toBeVisible();
});

test("more than four countries of a continent are on a pad that flips up", async ({ page }) => {
  await withStamps(page, [["KE", 2], ["GH", 1], ["EG", 3], ["ML", 4], ["TD", 2]]);
  await page.goto("/passport");
  await next(page).click();
  const africa = openPage(page);
  const top = africa.locator(".pad-sheet:not([inert])");
  const chad = top.getByRole("img", { name: /^Chad, / });
  const kenya = top.getByRole("img", { name: /^Kenya, / });
  const at = africa.getByRole("status");
  const before = africa.getByRole("button", { name: "Sheet before" });
  await expect(at).toHaveText("1 / 2");
  await expect(before).toBeDisabled();
  await expect(kenya).toBeVisible();
  await expect(chad).toHaveCount(0); // under the first sheet, and out of reach

  await top.getByRole("button", { name: "Turn to 1 more from Africa" }).click();
  await expect(at).toHaveText("2 / 2");
  await expect(chad).toBeVisible();
  await expect(kenya).toHaveCount(0);
  await before.click();
  await expect(kenya).toBeVisible();
  await page.waitForTimeout(700);

  // Pushed up and pulled down. A short push falls back, and the book itself stays where it is.
  const box = (await africa.locator(".pad").boundingBox())!;
  const push = async (from: number, to: number) => {
    const x = box.x + box.width / 2;
    await page.mouse.move(x, box.y + box.height * from);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(x, box.y + box.height * (from + ((to - from) * i) / 8));
      await page.waitForTimeout(40);
    }
    await page.mouse.up();
    await page.waitForTimeout(700);
  };
  await push(0.9, 0.8);
  await expect(at).toHaveText("1 / 2");
  await push(0.9, 0.3);
  await expect(at).toHaveText("2 / 2");
  await push(0.9, 0.3); // nothing further
  await expect(at).toHaveText("2 / 2");
  // It is still at that sheet after a visit to a story.
  await africa.getByRole("link", { name: /Village clinic/ }).click();
  await expect(page).toHaveURL(/\/story\/2$/);
  await page.goBack();
  await expect(at).toHaveText("2 / 2");
  await push(0.2, 0.8);
  await expect(at).toHaveText("1 / 2");
  await expect(africa.getByRole("heading", { name: "Africa" })).toBeVisible();
});

test("a page follows the finger, and only turns when it is taken far enough", async ({ page }) => {
  await withStamps(page, [["KE", 2]]);
  await page.goto("/passport");
  await next(page).click();
  const africa = openPage(page);
  await expect(africa.getByRole("link", { name: /Village clinic/ })).toBeVisible();
  const box = (await africa.getByRole("link", { name: /Village clinic/ }).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const swipe = async (dx: number, dy = 0) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(x + (dx * i) / 8, y + (dy * i) / 8);
      await page.waitForTimeout(40);
    }
    await page.mouse.up();
  };
  const name = page.getByRole("status").filter({ hasText: /Cover|Africa|Asia/ });
  await swipe(-25);
  await expect(name).toHaveText("Africa");
  await swipe(20, 140);
  await expect(name).toHaveText("Africa");
  await swipe(-100);
  await expect(name).toHaveText("Asia");
  await page.waitForTimeout(600);
  await swipe(120);
  await expect(name).toHaveText("Africa");
  await page.waitForTimeout(600);
  await swipe(120);
  await expect(name).toHaveText("Cover");
  await expect(page).toHaveURL(/\/passport$/); // a swipe over a story never opens it
});

test("turning on keeps the next page drawn the whole time", async ({ page }) => {
  await withStamps(page, [["KE", 2], ["JP", 1]]);
  await page.goto("/passport");
  await page.waitForTimeout(400);
  const seen = await page.evaluate(async () => {
    const africa = document.querySelector('[data-leaf="1"]')!;
    const button = document.querySelector<HTMLElement>('[aria-label="Next page"]')!;
    button.click();
    let whole = true;
    const until = performance.now() + 600;
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame);
      const style = getComputedStyle(africa);
      whole &&= style.visibility === "visible" && style.opacity === "1";
    }
    return { whole, same: africa === document.querySelector('[data-leaf="1"]') };
  });
  expect(seen).toEqual({ whole: true, same: true });
});

test("the book sounds like paper, and is silent with sounds off", async ({ page }) => {
  await page.addInitScript(() => {
    const make = BaseAudioContext.prototype.createBufferSource;
    const count = window as unknown as { sheets: number; knocks: number };
    count.sheets = count.knocks = 0;
    const knock = BaseAudioContext.prototype.createOscillator;
    BaseAudioContext.prototype.createOscillator = function () {
      count.knocks++;
      return knock.call(this);
    };
    BaseAudioContext.prototype.createBufferSource = function () {
      count.sheets++;
      return make.call(this);
    };
  });
  const sheets = () => page.evaluate(() => (window as unknown as { sheets: number }).sheets);
  const knocks = () => page.evaluate(() => (window as unknown as { knocks: number }).knocks);
  await page.goto("/house");
  await page.getByRole("link", { name: "Your passport" }).click();
  await expect.poll(sheets).toBe(3); // a sheet under the mouse, up and over, and the way in
  await page.evaluate(() => ((window as unknown as { sheets: number }).sheets = 1));
  await next(page).click(); // the cover opens
  await expect.poll(sheets).toBe(2);
  await next(page).click(); // a page
  await expect.poll(sheets).toBe(3);
  await page.getByRole("button", { name: "Page before" }).click(); // a page back
  await expect.poll(sheets).toBe(4);
  await page.getByRole("button", { name: "Page before" }).click(); // the cover falls shut
  await expect.poll(sheets).toBe(5);
  await page.evaluate(() => {
    const at = Date.now();
    localStorage.setItem("goody.stamps", JSON.stringify(["KE", "GH", "EG", "ML", "TD"].map((country, i) => ({ country, story: 2, at: at + i }))));
    dispatchEvent(new Event("storage"));
  });
  await page.waitForTimeout(600);
  await next(page).click();
  await expect.poll(sheets).toBe(6);
  await openPage(page).getByRole("button", { name: "Turn to 1 more from Africa" }).click(); // up and over
  await expect.poll(sheets).toBe(8);
  expect(await knocks()).toBe(0); // no tick or thud anywhere

  await page.evaluate(() => localStorage.setItem("goody.settings", JSON.stringify({ sounds: false })));
  await page.reload();
  await next(page).click();
  await page.waitForTimeout(700);
  expect(await sheets()).toBe(0);
});

test("the passport is across from the jar, out of the way of its lid, and leads back to the tree", async ({ page }) => {
  await page.goto("/house");
  const [book, jar] = [page.getByRole("link", { name: "Your passport" }), page.getByRole("link", { name: "Your jar of good moments" })];
  const [a, b] = [(await book.boundingBox())!, (await jar.boundingBox())!];
  expect(a.x + a.width).toBeLessThan(b.x - 60);
  expect(Math.abs(a.y + a.height - b.y - b.height)).toBeLessThan(2);
  await book.click();
  await expect(page).toHaveURL(/\/passport$/);
  await expect(page.getByRole("navigation", { name: "Main" }).locator("[aria-current=page]")).toHaveText("House");
  await page.getByRole("link", { name: "Back to the tree" }).click();
  await expect(page).toHaveURL(/\/house$/);
  await expect(book).toBeVisible();
});

test("on a phone the book has a board and a binding all around its page", async ({ page }) => {
  await page.goto("/passport");
  await page.getByRole("button", { name: "Open your passport" }).click();
  const board = (await page.locator(".book").boundingBox())!;
  await expect.poll(async () => (await openPage(page).boundingBox())!.x - board.x).toBe(22); // its edge is under the binding, which is 28 wide
  const leaf = (await openPage(page).boundingBox())!;
  expect(board.x + board.width - leaf.x - leaf.width).toBeGreaterThan(5);
  // The binding is as tall as the whole book. The board and the page stop short of it, as far above as below.
  const over = await page.locator(".book").evaluate((el) => {
    const [all, cover] = [getComputedStyle(el, "::before"), getComputedStyle(el, "::after")];
    return { binding: [all.top, all.bottom], board: [cover.top, cover.bottom] };
  });
  expect(over).toEqual({ binding: ["0px", "0px"], board: ["5px", "5px"] });
  expect(leaf.y - board.y).toBeGreaterThan(5 + 5);
  expect(board.y + board.height - leaf.y - leaf.height).toBeGreaterThan(5 + 5);
  expect(board.x).toBeCloseTo(page.viewportSize()!.width - board.x - board.width, 0);
});
