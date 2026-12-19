import { expect, test, type Page } from "@playwright/test";

const cards = (page: Page) => page.getByRole("article");

async function fitsScreen(page: Page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
}

test("Discover shows stories, warmest first, without the dry old one", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Discover" })).toBeVisible();
  await expect(cards(page)).toHaveCount(20);
  await expect(cards(page).first()).toContainText("Sea turtle hatchlings");
  await expect(cards(page).filter({ hasText: "Village clinic" })).toContainText("first patients this week");
  await expect(page.getByText("Council approves")).toHaveCount(0);
  await fitsScreen(page);
  await page.getByRole("button", { name: "Show more stories" }).click();
  await expect(cards(page)).toHaveCount(28);
});

test("topics and places narrow the list", async ({ page }) => {
  await page.goto("/");
  const topics = page.getByRole("navigation", { name: "Topics" });
  await topics.getByRole("link", { name: "Health" }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(topics.getByRole("link", { name: "Health" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Place: Anywhere" }).click();
  const sheet = page.getByRole("dialog", { name: "Where in the world?" });
  await expect(sheet.getByRole("button", { name: "Kenya" })).toBeVisible();
  await sheet.getByRole("button", { name: "All of Asia" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Nothing here yet")).toBeVisible();
  await page.getByRole("link", { name: "Show all stories" }).click();
  await expect(cards(page)).toHaveCount(20);
});

test("a story page shows its progress, updates and sources", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Sea turtle hatchlings" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Sea turtle hatchlings/);
  await expect(page.getByRole("heading", { name: "The story so far" })).toBeVisible();
  await expect(page.getByText("The first 12 nests have now hatched")).toBeVisible();
  await expect(page.getByText("Where it stands: developing")).toBeVisible();
  const source = page.getByRole("link", { name: /First turtles reach the sea/ });
  await expect(source).toHaveAttribute("href", "https://example.org/11");
  await expect(source).toHaveAttribute("rel", /noopener/);
  await fitsScreen(page);
  await page.getByRole("link", { name: "Back to stories" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Discover" })).toBeVisible();
});

test("a followed story waits in Following", async ({ page }) => {
  await page.goto("/following");
  await expect(page.getByText("You aren't following any stories yet")).toBeVisible();
  await page.goto("/story/2");
  const follow = page.getByRole("button", { name: /^Follow: Village clinic/ });
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Following" }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("Village clinic");
  await fitsScreen(page);
  await page.reload();
  await page.getByRole("button", { name: /^Follow: Village clinic/ }).click();
  await expect(page.getByText("You aren't following any stories yet")).toBeVisible();
});

test("an unknown story gets a way back", async ({ page }) => {
  for (const id of ["999", "abc"]) {
    await page.goto(`/story/${id}`);
    await expect(page.getByText("We can't find that story")).toBeVisible();
  }
});

test("the stories address rejects bad requests", async ({ request }) => {
  expect((await request.get("/api/stories?ids=1;drop")).status()).toBe(400);
  expect((await request.get("/api/stories?show=9999")).status()).toBe(400);
  expect(await (await request.get("/api/stories?show=0")).json()).toMatchObject({ cards: [], total: 28, newest: 124 });
});

/** Drags one finger across the page. */
async function swipe(page: Page, from: [number, number], to: [number, number]) {
  const touch = await page.context().newCDPSession(page);
  const at = (i: number) => ({ x: from[0] + ((to[0] - from[0]) * i) / 8, y: from[1] + ((to[1] - from[1]) * i) / 8 });
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0)] });
  for (let i = 1; i <= 8; i++) {
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at(i)] });
    await page.waitForTimeout(16);
  }
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test("swiping turns to the next topic and back, and stops at the ends", async ({ page }) => {
  await page.goto("/");
  const on = page.getByRole("navigation", { name: "Topics" }).locator("[aria-current=page]");
  await expect(on).toHaveText("All");
  await page.waitForLoadState("networkidle");
  await swipe(page, [90, 600], [330, 600]);
  await expect(on).toHaveText("All");
  await swipe(page, [330, 600], [80, 600]);
  await expect(on).toHaveText("Community");
  await expect(page).toHaveURL(/topic=community/);
  await expect(cards(page)).toHaveCount(1);
  await fitsScreen(page);
  await page.waitForTimeout(100);
  await swipe(page, [90, 600], [330, 600]);
  await expect(on).toHaveText("All");
  await expect(cards(page)).toHaveCount(20);
});

test("a sideways trackpad push turns one topic", async ({ page }) => {
  await page.goto("/");
  const on = page.getByRole("navigation", { name: "Topics" }).locator("[aria-current=page]");
  await page.waitForLoadState("networkidle");
  await page.mouse.move(200, 600);
  for (let i = 0; i < 14; i++) await page.mouse.wheel(40, 0);
  await expect(on).toHaveText("Community");
  await page.waitForTimeout(600);
  await expect(on).toHaveText("Community");
});

test("going back from a story returns to the same topic", async ({ page }) => {
  await page.goto("/?topic=health_medicine");
  await page.getByRole("link", { name: "Village clinic" }).click();
  await page.getByRole("link", { name: "Back to stories" }).click();
  await expect(page).toHaveURL(/topic=health_medicine/);
});

test("reels show one story at a time, load more, and open from the picture", async ({ page }) => {
  await page.goto("/reels");
  await expect(cards(page)).toHaveCount(12);
  await expect(cards(page).first()).toBeInViewport({ ratio: 0.95 });
  await expect(cards(page).nth(1)).not.toBeInViewport();
  await fitsScreen(page);
  await page.getByRole("region", { name: "Stories" }).focus();
  for (let i = 1; i <= 3; i++) {
    await page.keyboard.press("PageDown");
    await expect(cards(page).nth(i)).toBeInViewport({ ratio: 0.95 });
    await page.waitForTimeout(500); // let the snap finish before the next press
  }
  await cards(page).nth(11).scrollIntoViewIfNeeded();
  await expect(cards(page)).toHaveCount(24);
  const picture = cards(page).nth(11).locator(".reel-picture");
  const address = await picture.getAttribute("href");
  await picture.click();
  await expect(page).toHaveURL(new RegExp(`${address}$`));
});

test("following makes a sound, and so does changing page or topic", async ({ page }) => {
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    const w = window as unknown as { knocks: number };
    w.knocks = 0;
    OscillatorNode.prototype.start = function (t) {
      w.knocks++;
      return start.call(this, t);
    };
  });
  await page.goto("/story/2");
  await page.getByRole("button", { name: /^Follow: Village clinic/ }).click();
  await page.waitForFunction(() => (window as unknown as { knocks: number }).knocks === 2);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Discover" }).click();
  await page.waitForFunction(() => (window as unknown as { knocks: number }).knocks === 3);
  await page.getByRole("navigation", { name: "Topics" }).getByRole("link", { name: "Health" }).click();
  await page.waitForFunction(() => (window as unknown as { knocks: number }).knocks === 4);
});

test("the bottom menu eases each page in, first visit or not", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { eased: number };
    w.eased = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if ((args[1] as KeyframeAnimationOptions)?.id === "page-in") w.eased += 1;
      return animate.apply(this, args);
    };
  });
  const eased = () => page.evaluate(() => (window as unknown as { eased: number }).eased);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(await eased()).toBe(0);
  const menu = page.getByRole("navigation", { name: "Main" });
  for (const [i, name] of ["Following", "Reels", "Discover", "Reels"].entries()) {
    await menu.getByRole("link", { name }).click();
    await expect(menu.locator("[aria-current=page]")).toHaveText(name);
    await expect.poll(eased).toBe(i + 1);
  }
  await expect(cards(page).first()).toBeInViewport({ ratio: 0.95 });
  await cards(page).first().getByRole("link", { name: /^Read:/ }).click();
  await expect(page).toHaveURL(/story/);
  expect(await eased()).toBe(4);
});
