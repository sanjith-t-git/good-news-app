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
  await expect(cards(page)).toHaveCount(40);
  await expect(cards(page).first()).toContainText("Sea turtle hatchlings");
  await expect(cards(page).filter({ hasText: "Village clinic" })).toContainText("first patients this week");
  await expect(page.getByText("Council approves")).toHaveCount(0);
  await fitsScreen(page);
  await page.getByRole("button", { name: "Show more stories" }).click();
  await expect(cards(page)).toHaveCount(48);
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
  await sheet.getByRole("button", { name: "Show stories" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Nothing here yet")).toBeVisible();
  await page.getByRole("link", { name: "Show all stories" }).click();
  await expect(cards(page)).toHaveCount(40);
});

test("Latest and Trending put the list in the order they say, in every topic and in Reels", async ({ page }) => {
  // Seen stories go last in Goody's own order. In these two they stay in their place.
  const order = async (sort: string) => {
    const { cards } = (await (await page.request.get(`/api/stories?sort=${sort}&show=40`)).json()) as { cards: { id: number; title: string; at: string }[] };
    return cards;
  };
  const latest = await order("latest");
  expect(latest.map((c) => c.at)).toEqual([...latest.map((c) => c.at)].sort((a, b) => Date.parse(b) - Date.parse(a)));
  await page.addInitScript((id) => localStorage.setItem("goody.seen", JSON.stringify([id])), latest[0].id);
  await page.goto("/");
  await page.getByRole("button", { name: "Order: For you" }).click();
  await page.getByRole("dialog", { name: "Which stories first?" }).getByRole("button", { name: /^Latest/ }).click();
  await expect(page).toHaveURL(/\?sort=latest$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(cards(page).first()).toContainText(latest[0].title);
  await expect(cards(page).nth(1)).toContainText(latest[1].title);
  await expect(page.getByText("New stories arrive")).toHaveCount(0);

  await page.getByRole("navigation", { name: "Topics" }).getByRole("link", { name: "Health" }).click();
  await expect(page).toHaveURL(/topic=health_medicine&sort=latest$/);
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole("navigation", { name: "Topics" }).getByRole("link", { name: "All" }).click();
  await expect(page).toHaveURL(/\/\?sort=latest$/);
  await fitsScreen(page);

  await page.getByRole("link", { name: "Reels" }).click();
  await expect(page).toHaveURL(/\/reels\?sort=latest$/);
  await expect(page.locator(".reel").first()).toContainText(latest[0].title);
  await page.getByRole("button", { name: "Filters: Latest" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Trending/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Show stories" }).click();
  await expect(page.locator(".reel").first()).toContainText((await order("trending"))[0].title);
});

test("a story page shows its progress, updates and sources", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Sea turtle hatchlings" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Sea turtle hatchlings/);
  await expect(page.getByRole("heading", { name: "The story so far" })).toBeVisible();
  await expect(page.getByText("The first 12 nests have now hatched")).toBeVisible();
  await expect(page.getByText("Summarized with AI from the reports linked below.")).toBeVisible();
  // Told in our own words, so none of the outlets' own.
  expect(await page.content()).not.toContain("Volunteers counted hatchlings");
  expect(await (await page.request.get("/api/stories?story=1")).text()).not.toContain("Volunteers counted hatchlings");
  await expect(page.getByText("Where it stands: developing")).toBeVisible();
  const source = page.locator("section", { has: page.getByRole("heading", { name: "Read the full stories" }) }).getByRole("link", { name: /First turtles reach the sea/ });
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
  await expect(page.getByText("Watching for: The clinic treating its first patients (Written with AI.)")).toBeVisible();
  const follow = page.getByRole("button", { name: /^Follow(ing| story)?: Village clinic/ });
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Following" }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("Village clinic");
  await fitsScreen(page);
  await page.reload();
  await page.getByRole("button", { name: /^Follow(ing| story)?: Village clinic/ }).click();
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
  expect(await (await request.get("/api/stories?show=0")).json()).toMatchObject({ cards: [], total: 48 });
});

/** Drags one finger across the page. */
async function swipe(page: Page, from: [number, number], to: [number, number], steps = 8) {
  const touch = await page.context().newCDPSession(page);
  const at = (i: number) => ({ x: from[0] + ((to[0] - from[0]) * i) / steps, y: from[1] + ((to[1] - from[1]) * i) / steps });
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(0)] });
  for (let i = 1; i <= steps; i++) {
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
  await expect(cards(page)).toHaveCount(40);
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

test("quick swipes in a row turn a topic each", async ({ page }) => {
  await page.goto("/");
  const on = page.getByRole("navigation", { name: "Topics" }).locator("[aria-current=page]");
  await page.waitForLoadState("networkidle");
  for (let i = 0; i < 4; i++) await swipe(page, [330, 600], [150, 600], 4);
  await expect(on).toHaveText("Animals");
  for (let i = 0; i < 4; i++) await swipe(page, [90, 600], [270, 600], 4);
  await expect(on).toHaveText("All");
  await expect(cards(page)).toHaveCount(40);
  await fitsScreen(page);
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

test("anywhere on a reel's words opens the story, but its buttons do their own work", async ({ page }) => {
  const reel = cards(page).first();
  const words = reel.locator(".reel-words");
  const places = [
    () => reel.getByRole("heading").boundingBox(),
    () => words.locator("h2 + p").boundingBox(),
    async () => ({ ...(await words.boundingBox())!, height: 16 }), // the empty strip above the words
  ];
  for (const place of places) {
    await page.goto("/reels");
    const address = await reel.locator(".reel-picture").getAttribute("href");
    const box = (await place())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveURL(new RegExp(`${address}$`));
  }
  await page.goto("/reels");
  const button = reel.getByRole("button", { name: /^(Follow|Keep)/ }).first();
  await button.click();
  await expect(reel.getByRole("button", { name: /^(Following|Kept)/ }).first()).toBeVisible();
  await expect(page).toHaveURL(/reels$/);
});

test("a story without its text waits, and opens only from its link", async ({ page, request }) => {
  const feed = await (await request.get("/api/stories?show=300")).json();
  expect(feed.order).not.toContain(200);
  expect(feed.order).toContain(2);
  await page.goto("/story/200");
  await expect(page.getByRole("heading", { name: "Bakery feeds its whole street" })).toBeVisible();
});

test("completed stories wait at the end of Following, with Keep on the left", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("goody.following", "[124,2,1]"));
  await page.goto("/following");
  const cards = page.getByRole("article");
  await expect(cards.getByRole("heading")).toHaveText([/^Village clinic/, /^Sea turtle/, /^Town library.* 25$/]);
  const keep = page.getByRole("button", { name: /^(Keep|Kept)( in treehouse)?: / });
  await expect(keep).toHaveCount(1);
  const [left, right] = [(await keep.boundingBox())!, (await cards.last().getByRole("button", { name: /^Follow(ing| story)?: / }).boundingBox())!];
  expect(left.x + left.width).toBeLessThan(right.x);
  expect(left.x - (await cards.last().boundingBox())!.x).toBeLessThan(20);
  await keep.click();
  await expect(keep).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => localStorage.getItem("goody.kept"))).toContain('"id":124');
  await expect(cards).toHaveCount(3);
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
  await page.getByRole("button", { name: /^Follow(ing| story)?: Village clinic/ }).click();
  await page.waitForFunction(() => (window as unknown as { knocks: number }).knocks === 4);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Discover" }).click();
  await page.waitForFunction(() => (window as unknown as { knocks: number }).knocks === 6);
  await page.getByRole("navigation", { name: "Topics" }).getByRole("link", { name: "Health" }).click();
  await page.waitForFunction(() => (window as unknown as { knocks: number }).knocks === 8);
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
  for (const [i, name] of ["Following", "Discover", "Following", "Discover"].entries()) {
    await menu.getByRole("link", { name }).click();
    await expect(menu.locator("[aria-current=page]")).toHaveText(name);
    await expect.poll(eased).toBe(i + 1);
  }
  await page.getByRole("navigation", { name: "View" }).getByRole("link", { name: "Reels" }).click();
  await expect(cards(page).first()).toBeInViewport({ ratio: 0.95 });
  await expect.poll(eased).toBe(5);
  await cards(page).first().getByRole("link", { name: /^Read story:/ }).click();
  await expect(page).toHaveURL(/story/);
  expect(await eased()).toBe(5);
});

const titleOf = (page: Page, i: number) => cards(page).nth(i).getByRole("heading").innerText();
const seenIds = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("goody.seen") ?? "[]") as number[]);

test("every refresh puts another unseen story on top", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => localStorage.getItem("goody.led"));
  const tops = [await titleOf(page, 0)];
  await page.evaluate(() => window.scrollTo(0, 900));
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(cards(page).first()).not.toContainText(tops.at(-1)!);
    await expect(page.locator("html[data-sorting]")).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    tops.push(await titleOf(page, 0));
  }
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Discover" }).click();
  await expect(cards(page).first()).not.toContainText(tops.at(-1)!);
  tops.push(await titleOf(page, 0));
  expect(new Set(tops).size).toBe(4);
});

test("a story counts as seen after three seconds, then moves below the break", async ({ page }) => {
  await page.goto("/");
  const top = await titleOf(page, 0);
  await page.waitForTimeout(1200);
  expect(await seenIds(page)).toEqual([]);
  await expect.poll(() => seenIds(page), { timeout: 8000 }).toEqual([1]);
  expect(await titleOf(page, 0)).toBe(top);
  await page.reload();
  await expect(cards(page)).toHaveCount(40);
  await expect(page.getByText("already seen")).toHaveCount(0);
  await expect(page.getByText(top)).toHaveCount(0);
  await page.getByRole("button", { name: "Show more stories" }).click();
  await expect(cards(page)).toHaveCount(48);
  await expect(page.getByText("Below are older stories")).toBeVisible();
  await expect(cards(page).last()).toContainText(top);
  await fitsScreen(page);
});

test("with everything seen, the message comes first, on Discover and in reels", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("goody.seen", JSON.stringify(Array.from({ length: 200 }, (_, i) => i + 1)));
  });
  await page.goto("/");
  const message = page.getByRole("heading", { name: "You've seen all the stories for today" });
  await expect(message).toBeInViewport();
  await expect(cards(page)).toHaveCount(40);
  expect((await message.boundingBox())!.y).toBeLessThan((await cards(page).first().boundingBox())!.y);
  await page.goto("/reels");
  await expect(message).toBeInViewport();
  await expect(cards(page).first()).not.toBeInViewport();
  await page.getByRole("region", { name: "Stories" }).focus();
  await page.keyboard.press("PageDown");
  await expect(cards(page).first()).toBeInViewport({ ratio: 0.95 });
});

test("opening a story counts as seeing it", async ({ page }) => {
  await page.goto("/story/2");
  await expect.poll(() => seenIds(page)).toEqual([2]);
});

/** The top story once it is no longer `before`. */
async function nextTop(page: Page, before: string) {
  await expect(cards(page).first()).not.toContainText(before);
  await expect(page.locator("[data-pulled]")).toHaveCount(0);
  return titleOf(page, 0);
}

for (const path of ["/", "/reels"]) {
  test(`pulling down at the top of ${path} brings another story`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const top = await titleOf(page, 0);
    // A short pull springs back.
    await swipe(page, [200, 300], [200, 340]);
    await expect(page.locator("[data-pulled]")).toHaveCount(0);
    expect(await titleOf(page, 0)).toBe(top);
    await swipe(page, [200, 300], [205, 560]);
    await expect(page.getByText("Getting new stories")).toBeAttached();
    const second = await nextTop(page, top);
    await expect(cards(page).first()).toBeInViewport();
    // The open tab does the same from further down.
    await page.getByRole("region", { name: "Stories" }).or(page.locator("main")).first().hover();
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(700);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Discover" }).click();
    await nextTop(page, second);
    await expect(cards(page).first()).toBeInViewport();
    await fitsScreen(page);
  });
}

test("a trackpad pull refreshes, and a refresh without a connection says so", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const top = await titleOf(page, 0);
  await page.mouse.move(200, 500);
  for (let i = 0; i < 16; i++) await page.mouse.wheel(0, -60);
  const second = await nextTop(page, top);
  await page.route("**/api/stories*", (r) => r.abort());
  await swipe(page, [200, 300], [200, 560]);
  await expect(page.getByText("Couldn't refresh")).toBeVisible();
  await expect(page.locator("[data-pulled]")).toHaveCount(0);
  expect(await titleOf(page, 0)).toBe(second);
});

test("pulling works again right after a refresh and a little scrolling", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  let top = await titleOf(page, 0);
  await swipe(page, [200, 300], [200, 560]);
  top = await nextTop(page, top);
  // One touch scrolls back up and, without lifting, pulls.
  await swipe(page, [200, 600], [200, 480]);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(40);
  await swipe(page, [200, 250], [200, 760], 30);
  await nextTop(page, top);
});

test("a trackpad scrolls down and back up, then pulls, all without a pause", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const top = await titleOf(page, 0);
  await page.evaluate(() => {
    const w = window as unknown as { wrong: number };
    w.wrong = 0;
    addEventListener("wheel", () => {
      if (window.scrollY > 1 && document.querySelector("[data-pulled]")) w.wrong++;
    });
  });
  await page.mouse.move(200, 500);
  for (const d of [80, 120, 120, 80, 30]) await page.mouse.wheel(0, d);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(40);
  // Up again, coasting to a stop at the top, with the next push before it has ended.
  for (const d of [-150, -150, -120, -90, -60, -40, -25, -16, -10, -6, -4]) await page.mouse.wheel(0, d);
  for (let i = 0; i < 16; i++) await page.mouse.wheel(0, -70);
  await nextTop(page, top);
  expect(await page.evaluate(() => (window as unknown as { wrong: number }).wrong)).toBe(0);
});

test("reels open on the first unseen story and never jump ahead while more load", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("goody.seen")) {
      localStorage.setItem("goody.seen", JSON.stringify(Array.from({ length: 12 }, (_, i) => i + 1)));
    }
  });
  await page.route("**/api/stories?ids=*", async (r) => {
    await new Promise((done) => setTimeout(done, 400));
    await r.continue();
  });
  const box = page.getByRole("region", { name: "Stories" });
  await page.goto("/");
  await page.getByRole("navigation", { name: "View" }).getByRole("link", { name: "Reels" }).click();
  await expect(cards(page)).toHaveCount(12);
  await expect(cards(page).first()).toBeInViewport({ ratio: 0.95 });
  expect(await box.evaluate((el) => el.scrollTop)).toBe(0);
  // Straight to the end, before the next ones are there.
  await box.evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: "instant" }));
  await expect(cards(page).nth(12)).toBeInViewport({ ratio: 0.95 });
});

test("an unfollowed story can be brought back for a few seconds", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("goody.following")) localStorage.setItem("goody.following", "[1,2,3]");
  });
  await page.goto("/following");
  await expect(cards(page)).toHaveCount(3);
  const follow = page.getByRole("button", { name: /^Follow(ing| story)?: Village clinic/ });
  const saved = () => page.evaluate(() => localStorage.getItem("goody.following"));
  await follow.click();
  await expect(cards(page)).toHaveCount(2);
  expect(await saved()).toBe("[1,3]");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(cards(page).nth(1)).toContainText("Village clinic");
  await expect(cards(page).nth(1)).toBeVisible();
  expect(await saved()).toBe("[1,2,3]");
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  await follow.click();
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await page.waitForTimeout(4500);
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
  expect(await saved()).toBe("[1,3]");
  await fitsScreen(page);
});

test("the Goody logo goes to Discover, and refreshes only when already there", async ({ page }) => {
  const logo = page.getByRole("link", { name: "Goody, go to Discover" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const top = await titleOf(page, 0);
  for (const name of ["Following", "story"]) {
    if (name === "story") await cards(page).first().getByRole("heading").getByRole("link").click();
    else await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();
    await expect(page).not.toHaveURL(/\/$/);
    await logo.click();
    await expect(page).toHaveURL(/\/$/);
    await page.waitForTimeout(900); // longer than a refresh takes to change the top story
    expect(await titleOf(page, 0)).toBe(top);
  }
  await logo.click();
  const second = await nextTop(page, top);
  expect(second).not.toBe(top);
  await page.getByRole("navigation", { name: "View" }).getByRole("link", { name: "Reels" }).click();
  await expect(page).toHaveURL(/reels/);
  const reel = await titleOf(page, 0);
  await logo.click();
  await nextTop(page, reel);
  await expect(page).toHaveURL(/reels/);
});

test("reels take the same filters as the list, and switching views keeps them", async ({ page }) => {
  const view = page.getByRole("navigation", { name: "View" });
  const box = page.getByRole("region", { name: "Stories" });
  await page.goto("/reels");
  await expect(cards(page)).toHaveCount(12);
  await box.evaluate((el) => el.scrollTo({ top: el.clientHeight * 2, behavior: "instant" }));
  await page.getByRole("button", { name: "Filters: All stories" }).click();
  const sheet = page.getByRole("dialog", { name: "Which stories?" });
  await sheet.getByRole("button", { name: "Health" }).click();
  await sheet.getByRole("button", { name: "Kenya" }).click();
  await sheet.getByRole("button", { name: "Show stories" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: "2 filters: Health · Kenya" })).toBeVisible();
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toBeInViewport({ ratio: 0.95 });
  await fitsScreen(page);

  await view.getByRole("link", { name: "Stories" }).click();
  await expect(page.getByRole("button", { name: "Place: Kenya" })).toBeVisible();
  await expect(cards(page)).toHaveCount(1);
  await view.getByRole("link", { name: "Reels" }).click();
  await expect(page).toHaveURL(/reels\?topic=health_medicine&place=KE/);
  await expect(cards(page)).toHaveCount(1);
  await page.reload();
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toBeInViewport({ ratio: 0.95 });

  await page.getByRole("button", { name: "2 filters: Health · Kenya" }).click();
  await sheet.getByRole("button", { name: "Kenya" }).click();
  await sheet.getByRole("button", { name: "All of Asia" }).click();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("Nothing here yet")).toBeInViewport();
  await page.getByRole("button", { name: "Show all stories" }).click();
  await expect(cards(page)).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Filters: All stories" })).toBeVisible();
});

test("sounds come back after the page was away, and when the old output is stuck", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { heard: number[]; made: number; stuck: boolean };
    Object.assign(w, { heard: [], made: 0, stuck: false });
    const number = new WeakMap<BaseAudioContext, number>();
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        number.set(this, ++w.made);
      }
      resume() {
        return w.stuck && number.get(this) === w.made ? ((w.stuck = false), new Promise<void>(() => {})) : super.resume();
      }
    };
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (t) {
      w.heard.push(number.get(this.context) ?? 0);
      return start.call(this, t);
    };
  });
  const heard = () => page.evaluate(() => [...(window as unknown as { heard: number[] }).heard]);
  await page.goto("/story/2");
  const follow = page.getByRole("button", { name: /^Follow(ing| story)?: Village clinic/ });
  await follow.click();
  await expect.poll(heard).toEqual([1, 1, 1, 1]);
  // Away to another app and back: a new output is opened.
  await page.evaluate(() => {
    for (const state of ["hidden", "visible"]) {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }
  });
  await follow.click();
  await expect.poll(heard).toEqual([1, 1, 1, 1, 2, 2]);
  // An output that never answers is replaced, and the sound still plays once.
  await page.evaluate(() => {
    const w = window as unknown as { stuck: boolean };
    document.addEventListener("click", () => (w.stuck = true), { capture: true, once: true });
  });
  await follow.click();
  await expect.poll(heard).toEqual([1, 1, 1, 1, 2, 2, 3, 3, 3, 3]);
});

test("several topics and places can be on together, and a second tap takes one off", async ({ page }) => {
  const topics = page.getByRole("navigation", { name: "Topics" });
  const chip = (name: string) => topics.getByRole("link", { name });
  const on = topics.locator("[aria-current]");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await chip("Health").click();
  await expect(cards(page)).toHaveCount(1);
  await chip("Animals").click();
  await expect(on).toHaveText(["Health", "Animals"]);
  await expect(cards(page)).toHaveCount(2);
  await page.reload();
  await expect(on).toHaveText(["Health", "Animals"]);
  await expect(cards(page)).toHaveCount(2);

  await page.getByRole("button", { name: "Place: Anywhere" }).click();
  const sheet = page.getByRole("dialog", { name: "Where in the world?" });
  await sheet.getByRole("button", { name: "Kenya" }).click();
  await expect(cards(page)).toHaveCount(1);
  await sheet.getByRole("button", { name: "Costa Rica" }).click();
  await sheet.getByRole("button", { name: "Show stories" }).click();
  await expect(page.getByRole("button", { name: /^Place: (Kenya, Costa Rica|Costa Rica, Kenya)$/ })).toHaveText("2 places");
  await expect(cards(page)).toHaveCount(2);
  await fitsScreen(page);

  // The same choice in Reels, changed there, and back.
  const view = page.getByRole("navigation", { name: "View" });
  await view.getByRole("link", { name: "Reels" }).click();
  const filters = page.getByRole("button", { name: /^(\d+ f|F)ilters:/ });
  await expect(filters).toHaveText("4 filters");
  await expect(cards(page)).toHaveCount(2);
  await filters.click();
  const all = page.getByRole("dialog", { name: "Which stories?" });
  await all.getByRole("button", { name: "Animals" }).click();
  await all.getByRole("button", { name: "Show stories" }).click();
  await expect(cards(page)).toHaveCount(1);
  await view.getByRole("link", { name: "Stories" }).click();
  await expect(on).toHaveText(["Health"]);
  await expect(cards(page)).toHaveCount(1);
  await chip("Health").click();
  await expect(on).toHaveText(["All"]);
  await expect(cards(page)).toHaveCount(2);
});

test("chosen topics come to the front with dark text, and swiping keeps the row", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const row = page.getByRole("navigation", { name: "Topics" });
  const chips = row.getByRole("link");
  const still = () => expect(row).not.toHaveAttribute("data-moving", /./);
  const inks = () =>
    row.locator("[aria-current]").evaluateAll((all) => all.map((c) => getComputedStyle(c).color));
  const scrolled = () => row.evaluate((el) => Math.round(el.scrollLeft));
  await row.evaluate((el) => el.scrollTo({ left: 420, behavior: "instant" }));
  // A test click may first nudge the row to bring a chip fully into view, so the place to keep is
  // the one at the moment of the tap.
  await row.evaluate((el) =>
    el.addEventListener("pointerdown", () => (el.dataset.tapped = String(Math.round(el.scrollLeft))), true),
  );
  const tapped = () => row.evaluate((el) => Number(el.dataset.tapped));
  await row.getByRole("link", { name: "Rescue" }).click();
  await expect(chips.nth(1)).toHaveText("Rescue");
  await still();
  // The row itself stays where it was scrolled to, ready for the next choice.
  expect(await tapped()).toBeGreaterThan(300);
  expect(await scrolled()).toBe(await tapped());
  await row.getByRole("link", { name: "Education" }).click();
  await expect(row.locator("[aria-current]")).toHaveText(["Rescue", "Education"]);
  await still();
  expect(await tapped()).toBeGreaterThan(300);
  expect(await scrolled()).toBe(await tapped());
  await row.evaluate((el) => el.scrollTo({ left: 0, behavior: "instant" }));
  await row.getByRole("link", { name: "Education" }).click();
  await expect(chips.nth(1)).toHaveText("Rescue");
  await still();
  await expect.poll(inks).toEqual(["rgb(19, 36, 27)"]);
  await row.getByRole("link", { name: "Science" }).click();
  await expect(row.locator("[aria-current]")).toHaveText(["Rescue", "Science"]);
  await expect(chips.nth(1)).toHaveText("Rescue");
  await still();
  await expect.poll(inks).toEqual(["rgb(19, 36, 27)", "rgb(19, 36, 27)"]);
  // Taking one off leaves the other in front, and the first one goes back to its place.
  await row.getByRole("link", { name: "Science" }).click();
  await expect(chips.nth(1)).toHaveText("Rescue");
  await expect(chips.nth(4)).toHaveText("Science");
  await expect.poll(inks).toEqual(["rgb(19, 36, 27)"]);
  await still();
  // A swipe goes to the next chip in the row and moves none of them.
  const before = await chips.allInnerTexts();
  await page.mouse.move(180, 600);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(40, 0);
  await expect(row.locator("[aria-current]")).toHaveText(["Community"]);
  expect(await chips.allInnerTexts()).toEqual(before);
  await row.getByRole("link", { name: "Community" }).click();
  await expect(row.locator("[aria-current]")).toHaveText(["All"]);
  await expect(chips.nth(1)).toHaveText("Community");
  await expect(chips.nth(2)).toHaveText("Health");
});

test("a topic that already stands next to the chosen one stays where it is", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const row = page.getByRole("navigation", { name: "Topics" });
  const chips = row.getByRole("link");
  const still = () => expect(row).not.toHaveAttribute("data-moving", /./);
  await row.getByRole("link", { name: "Education" }).click();
  await expect(chips.nth(1)).toHaveText("Education");
  await still();
  const before = await chips.allInnerTexts();
  expect(before[2]).toBe("Community");
  await row.getByRole("link", { name: "Community" }).click();
  await expect(row.locator("[aria-current]")).toHaveText(["Education", "Community"]);
  // Not even for a moment.
  expect(await chips.evaluateAll((all) => all.flatMap((c) => c.getAnimations()).filter((a) => (a.effect as KeyframeEffect).getKeyframes().some((k) => "transform" in k)).length)).toBe(0);
  expect(await chips.allInnerTexts()).toEqual(before);
});

test("opening and following move similar stories up, and a switch turns that off", async ({ page }) => {
  // This reader has met many library stories and opened stories from Kenya and the food pantry.
  await page.addInitScript(() => {
    if (localStorage.getItem("goody.taste")) return;
    if (sessionStorage.getItem("ready")) return;
    sessionStorage.setItem("ready", "1");
    const rows = [
      ...Array.from({ length: 30 }, (_, i) => [5000 + i, null, "education", "CA", 0, 99999]),
      ...Array.from({ length: 8 }, (_, i) => [6000 + i, "food", "community", "US", 1, 99999]),
    ];
    localStorage.setItem("goody.taste", JSON.stringify(rows));
  });
  await page.goto("/");
  await expect(page.locator("html[data-sorting]")).toHaveCount(0);
  await expect(cards(page).first()).toContainText("food pantry");

  await page.goto("/account");
  const picked = page.getByRole("switch", { name: "Stories picked for you" });
  await expect(picked).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("You seem to like: Community.")).toBeVisible();
  await fitsScreen(page);
  await picked.click();
  await expect(picked).toHaveAttribute("aria-checked", "false");
  expect(await page.evaluate(() => localStorage.getItem("goody.taste"))).toBeNull();
  await page.evaluate(() => localStorage.removeItem("goody.led"));
  await page.goto("/");
  await expect(cards(page).first()).toContainText("Sea turtle hatchlings");
  await page.goto("/story/2");
  await expect.poll(() => seenIds(page)).toContain(2);
  expect(await page.evaluate(() => localStorage.getItem("goody.taste"))).toBeNull();
});

test("an opened story is remembered on this device with what it was about", async ({ page }) => {
  await page.goto("/story/2");
  const rows = () => page.evaluate(() => JSON.parse(localStorage.getItem("goody.taste") ?? "[]") as unknown[][]);
  await expect.poll(async () => (await rows())[0]?.slice(0, 5)).toEqual([2, null, "health_medicine", "KE", 1]);
});

test("every card says when and where a story stands, in the same two places", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("article").nth(8)).toBeVisible();
  const cards = await page.getByRole("article").evaluateAll((all) =>
    all.map((card) => ({
      top: card.querySelector(".story-meta, .story-words > p")!.textContent!,
      foot: card.querySelector(".story-foot > p")!.textContent!,
      button: card.querySelector(".story-foot button")!.textContent!,
    })),
  );
  const kinds = new Set<string>();
  for (const { top, foot, button } of cards) {
    expect(top).toMatch(/ · (\d+\w+\sago|just\snow)$/);
    expect(foot).toBe(/Keep/.test(button) ? "Story completed" : "Developing");
    kinds.add(foot);
  }
  expect(kinds.size).toBe(2);
});

test("every step of a story opens its own article", async ({ page, context }) => {
  await context.route(/^https?:\/\/(?!localhost)/, (route) => route.fulfill({ contentType: "text/html", body: "an article" }));
  await page.goto("/story/1");
  const steps = page.locator("section", { has: page.getByRole("heading", { name: "How it unfolded" }) }).getByRole("listitem");
  await expect(steps).toHaveCount(2);
  const opened: string[] = [];
  for (const step of await steps.all()) {
    // Anywhere on it, not just on the headline.
    const [tab] = await Promise.all([page.waitForEvent("popup"), step.locator("p").last().click({ force: true })]);
    await tab.waitForURL(/^https?:/);
    opened.push(tab.url());
    expect(tab.url()).toBe(new URL((await step.getByRole("link").getAttribute("href"))!).href);
    await tab.close();
  }
  expect(new Set(opened).size).toBe(2);
});
