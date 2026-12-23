import { expect, test, type Browser, type Page } from "@playwright/test";

const DB = "http://localhost:3101";
const fresh = async (browser: Browser, options = {}) => (await browser.newContext({ storageState: { cookies: [], origins: [] }, ...options })).newPage();
const tour = (page: Page) => page.getByRole("dialog", { name: "Welcome to Goody" });
const heading = (page: Page) => tour(page).getByRole("heading");

test("a first visit gets a short tour, once", async ({ browser }) => {
  const page = await fresh(browser);
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto("/");
  await expect(tour(page)).toBeVisible();
  for (const title of ["Good news you can follow", "Your treehouse fills up", "A jar for good moments"]) {
    await expect(heading(page)).toHaveText(title); // the others are hidden from screen readers
    await page.getByRole("button", { name: "Next" }).click();
  }
  await expect(heading(page)).toHaveText("A passport to stamp");
  await expect(page.getByRole("button", { name: "Skip" })).toBeHidden();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(tour(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("article").first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(tour(page)).toHaveCount(0);

  await page.goto("/account");
  await page.getByRole("button", { name: "Take the welcome tour" }).click();
  await expect(tour(page)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(heading(page)).toHaveText("Your treehouse fills up");
  await page.keyboard.press("ArrowLeft");
  await expect(heading(page)).toHaveText("Good news you can follow");
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
  expect(problems).toEqual([]);
  await page.context().close();
});

test("the tour can be swiped and skipped, and fits small and wide screens", async ({ browser }) => {
  for (const viewport of [{ width: 320, height: 520 }, { width: 1280, height: 800 }]) {
    const page = await fresh(browser, { viewport });
    await page.goto("/reels");
    await expect(tour(page)).toBeVisible();
    const swipe = async (from: number, to: number) => {
      await page.mouse.move(viewport.width / 2 + from, 150);
      await page.mouse.down();
      await page.mouse.move(viewport.width / 2 + to, 155, { steps: 4 });
      await page.mouse.up();
    };
    await swipe(60, -60);
    await expect(heading(page)).toHaveText("Your treehouse fills up");
    await swipe(-60, 60);
    await expect(heading(page)).toHaveText("Good news you can follow");
    const outside = () =>
      tour(page).evaluate((el) => {
        const a = el.getBoundingClientRect();
        const parts = [...el.querySelectorAll("button, h2, .tour-card")].filter((e) => !e.closest("[data-side]"));
        const out = parts.map((e) => ({ e, b: e.getBoundingClientRect() })).filter(({ b }) => b.bottom > a.bottom + 1 || b.top < a.top - 1 || b.left < a.left - 1 || b.right > a.right + 1);
        return out.map(({ e, b }) => `${e.textContent} ${Math.round(b.left)},${Math.round(b.top)} to ${Math.round(b.right)},${Math.round(b.bottom)}`);
      });
    await expect.poll(outside).toEqual([]); // once it has walked back
    await page.getByRole("button", { name: "Skip" }).click();
    await expect(tour(page)).toHaveCount(0);
    await page.context().close();
  }
});

test("someone who came for a story reads it first, and the offer to install waits for the tour", async ({ browser }) => {
  const page = await fresh(browser, { reducedMotion: "reduce" });
  await page.goto("/story/2");
  await page.waitForTimeout(500);
  await expect(tour(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Discover", exact: true }).click();
  await expect(tour(page)).toBeVisible();
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(Object.assign(e, { prompt: async () => {}, userChoice: Promise.resolve({ outcome: "accepted" }) }));
  });
  await page.waitForTimeout(4500);
  await expect(page.getByText("Keep Goody on your phone?")).toHaveCount(0);
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByText("Keep Goody on your phone?")).toBeVisible({ timeout: 6000 });
  await page.context().close();
});

test("visits and followers are counted without saying who, and followers see how many others there are", async ({ browser, request }) => {
  const counts = async () => (await (await request.get(`${DB}/counts`)).json()) as Record<string, unknown>[];
  const counted = { cookies: [], origins: [{ origin: "http://localhost:3100", localStorage: [{ name: "goody.uncounted", value: "0" }, { name: "goody.tour", value: "1" }] }] };
  const one = await fresh(browser, { storageState: counted });
  await one.goto("/story/121?from=reddit");
  await expect(one).toHaveURL(/\/story\/121$/); // so that the word isn't shared on
  await expect.poll(counts).toEqual(
    expect.arrayContaining([
      { what: "count_visit", p_age: 0, p_gap: 0, p_source: "reddit" },
      { what: "count_use", p_what: "story" },
    ]),
  );
  const follow = (page: Page) => page.getByRole("button", { name: /^Follow(ing| story)?: / });
  await follow(one).click();
  await expect(one.getByText("You're the first to follow this")).toBeVisible();

  const two = await fresh(browser, { storageState: counted });
  await two.goto("/story/121");
  await follow(two).click();
  await expect(two.getByText("You and 1 other person follow this")).toBeVisible();
  await one.reload();
  await expect(one.getByText("You and 1 other person follow this")).toBeVisible();

  // Counted once each, and taken back on unfollowing.
  const visits = async () => (await counts()).filter((c) => c.what === "count_visit" || c.what === "count_use").length;
  await expect.poll(visits).toBe(4);
  const before = (await counts()).length;
  await one.reload();
  await one.waitForTimeout(3500);
  expect((await counts()).length).toBe(before);
  for (const page of [one, two]) await follow(page).click();
  await expect.poll(async () => (await counts()).filter((c) => (c.p_off as number[] | undefined)?.includes(121)).length).toBe(2);
  // Nothing in any of it could tell people apart.
  for (const c of await counts()) expect(Object.keys(c).every((k) => ["what", "p_age", "p_gap", "p_source", "p_what", "p_on", "p_off"].includes(k))).toBe(true);
  for (const page of [one, two]) await page.context().close();
});

test("a browser that asks not to be tracked isn't counted", async ({ browser, request }) => {
  const page = await fresh(browser, { storageState: { cookies: [], origins: [] } });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { value: false });
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
  });
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url()));
  await page.goto("/privacy");
  await page.waitForTimeout(3500);
  expect(asked.filter((u) => u.includes("count_"))).toEqual([]);
  expect((await request.get(`${DB}/counts`)).ok()).toBe(true);
  await page.context().close();
});

test("only somebody who runs Goody sees the numbers", async ({ page, browser }) => {
  await page.goto("/numbers");
  await expect(page.getByText("This page is for the people who run Goody")).toBeVisible();
  const enter = async (p: Page, email: string) => {
    await p.goto("/account");
    await p.getByRole("checkbox", { name: /13 or older/ }).check();
    await p.getByRole("button", { name: "Continue with Google" }).click();
    await p.getByLabel("Someone else").fill(email);
    await p.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(p.getByText("Your stories are saved in your account")).toBeVisible();
    await p.goto("/numbers");
  };
  await enter(page, "nosy@example.com");
  await expect(page.getByText("This page is for the people who run Goody")).toBeVisible();
  const mine = await (await browser.newContext()).newPage();
  await enter(mine, "ada@example.com");
  await expect(mine.getByRole("heading", { name: "People each day" })).toBeVisible();
  await expect(mine.getByRole("listitem").filter({ hasText: "Village clinic" })).toContainText("12");
  await expect(mine.getByText("40% (52 of 130)")).toBeVisible();
  await expect(mine.getByText("Too early to say")).toBeVisible();
  expect(await mine.evaluate(() => localStorage.getItem("goody.uncounted"))).toBe("1");
  await mine.context().close();
});

test("shared links bring a picture, and search engines find their way", async ({ page, request }) => {
  for (const [path, title] of [["/", "Goody"], ["/story/2", "Village clinic opens its doors"]]) {
    await page.goto(path);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", title);
    const address = new URL((await page.locator('meta[property="og:image"]').getAttribute("content"))!);
    const picture = await request.get(address.pathname + address.search);
    expect(picture.headers()["content-type"]).toBe("image/png");
    expect((await picture.body()).length).toBeGreaterThan(10_000);
  }
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /numbers");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/story/2</loc>");
  await page.goto("/account");
  await page.getByRole("link", { name: "Terms", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Terms", level: 1 })).toBeVisible();
});
