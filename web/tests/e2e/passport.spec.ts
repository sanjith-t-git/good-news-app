import { expect, test, type Page } from "@playwright/test";

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("goody.stamps") ?? "[]") as { country: string; story: number }[]);
const openPage = (page: Page) => page.locator(".book-leaf:not([inert])");
const next = (page: Page) => page.getByRole("button", { name: "Next page" });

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
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Passport" }).click();
  await expect(page.getByText("Read a story from anywhere to get your first stamp")).toBeVisible();
  await page.waitForTimeout(4000);
  expect(await saved(page)).toEqual([]);
});

test("the book turns with its buttons, and long continents get more pages", async ({ page }) => {
  await withStamps(page, [["KE", 2], ["GH", 1], ["EG", 3], ["ML", 4], ["TD", 2], ["CR", 1]]);
  await page.goto("/passport");
  await expect(openPage(page).getByText("6 countries on 2 continents")).toBeVisible();
  await expect(page.getByRole("button", { name: "Page before" })).toBeDisabled();
  await page.getByRole("button", { name: "Open your passport" }).click();
  await expect(page.getByText("page 1 of 2")).toBeVisible();
  await expect(openPage(page).getByRole("img")).toHaveCount(4);
  await next(page).click();
  await expect(openPage(page).getByRole("img", { name: /^Chad, / })).toBeVisible();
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
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Passport" }).click();
  await expect(openPage(page).getByRole("heading", { name: "Oceania" })).toBeVisible();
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
  await page.goto("/following");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Passport" }).click();
  await expect.poll(sheets).toBe(1);
  await next(page).click(); // the cover opens
  await expect.poll(sheets).toBe(2);
  await next(page).click(); // a page
  await expect.poll(sheets).toBe(3);
  await page.getByRole("button", { name: "Page before" }).click(); // a page back
  await expect.poll(sheets).toBe(4);
  await page.getByRole("button", { name: "Page before" }).click(); // the cover falls shut
  await expect.poll(sheets).toBe(5);
  expect(await knocks()).toBe(0); // no tick or thud anywhere

  await page.evaluate(() => localStorage.setItem("goody.settings", JSON.stringify({ sounds: false })));
  await page.reload();
  await next(page).click();
  await page.waitForTimeout(700);
  expect(await sheets()).toBe(0);
});
