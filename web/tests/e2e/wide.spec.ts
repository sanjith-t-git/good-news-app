import { expect, test, type Page } from "@playwright/test";

// The same browser on a laptop and on a tablet. The other files are all on a phone.
const laptop = { viewport: { width: 1440, height: 810 }, isMobile: false, hasTouch: false };
const lying = { viewport: { width: 1180, height: 820 } };
const standing = { viewport: { width: 820, height: 1180 } };

const menu = (page: Page) => page.getByRole("navigation", { name: "Main" });
const view = (page: Page) => page.getByRole("navigation", { name: "View" });
const open = (page: Page) => page.getByRole("region", { name: "The open story" });
const fills = async (page: Page) => {
  const { inner, scroll } = await page.evaluate(() => ({ inner: innerWidth, scroll: document.documentElement.scrollWidth }));
  expect(scroll).toBeLessThanOrEqual(inner);
};

/** Pushes with two fingers several times in a row, each while the last one is still coasting. */
async function pushes(page: Page, times: number, way = 1) {
  await page.evaluate(
    async ([times, way]) => {
      const el = document.querySelector("main")!;
      const tail = Array.from({ length: 60 }, (_, i) => 38 * 0.93 ** i);
      for (let n = 0; n < times; n++) {
        const steps = [3, 9, 20, 34, 42, 46, 46, 44, 42, 40, ...tail.slice(0, n < times - 1 ? 14 : 60)];
        for (const by of steps) {
          el.dispatchEvent(new WheelEvent("wheel", { deltaX: by * way, bubbles: true, cancelable: true }));
          await new Promise((r) => setTimeout(r, 8));
        }
      }
    },
    [times, way],
  );
}

test.describe("a laptop", () => {
  test.use(laptop);

  test("shows cards in columns, with the menu at the side", async ({ page }) => {
    await page.goto("/");
    const first = await page.getByRole("article").nth(0).boundingBox();
    const second = await page.getByRole("article").nth(1).boundingBox();
    expect(second!.x).toBeGreaterThan(first!.x + first!.width - 1);
    expect(second!.x + second!.width).toBeGreaterThan(1300);
    const side = await menu(page).boundingBox();
    expect(side!.height).toBe(810);
    for (const name of ["Discover", "Following", "Treehouse", "Jar", "Passport", "Account"]) {
      await expect(menu(page).getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expect(open(page)).toBeHidden();
    await fills(page);
  });

  test("a click on any card's picture opens its story", async ({ page }) => {
    await page.goto("/");
    for (const n of [0, 1, 2]) {
      const card = page.getByRole("article").nth(n);
      const address = await card.getByRole("link").first().getAttribute("href");
      await card.scrollIntoViewIfNeeded();
      const picture = (await card.locator(".art").boundingBox())!;
      await page.mouse.click(picture.x + picture.width / 2, picture.y + picture.height / 2);
      await expect(page).toHaveURL(address!);
      await page.goBack();
      await expect(page).toHaveURL("/");
    }
  });

  test("keeps everything inside a card, however narrow the first one gets", async ({ page }) => {
    await page.goto("/");
    // The longest a card's last line gets.
    await page.getByRole("article").first().locator(".story-foot").evaluate((foot) => {
      foot.firstElementChild!.textContent = "Story completed";
      const button = foot.querySelector("button")!;
      button.textContent = "Keep in the treehouse";
      button.style.whiteSpace = "nowrap";
    });
    for (const width of [1440, 1280, 1200, 1100, 1000, 820]) {
      await page.setViewportSize({ width, height: 810 });
      const past = await page.getByRole("article").first().evaluate((card) => {
        const words = card.querySelector(".story-words")!;
        const edge = words.getBoundingClientRect().right - parseFloat(getComputedStyle(words).paddingRight);
        return Math.max(card.scrollWidth - card.clientWidth, ...[...words.querySelectorAll("button, .story-text, h2")].map((e) => e.getBoundingClientRect().right - edge));
      });
      expect(past, `at ${width}`).toBeLessThanOrEqual(1);
    }
  });

  test("trackpad pushes in a row turn a topic each, without a wait", async ({ page }) => {
    await page.goto("/");
    const on = page.getByRole("navigation", { name: "Topics" }).locator("[aria-current=page]");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500); // the sound output opens in a quiet moment after the page has loaded
    await pushes(page, 4);
    await expect(on).toHaveText("Animals");
    await page.waitForTimeout(600);
    await expect(on).toHaveText("Animals");
    await expect(page).toHaveURL(/topic=animals_wildlife/);
    await pushes(page, 4, -1);
    await expect(on).toHaveText("All");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("article")).toHaveCount(40); // the rest of the page comes once the pushes end
  });

  test("opens stories beside the list, and remembers that view", async ({ page }) => {
    await page.goto("/");
    await view(page).getByRole("link", { name: "List beside the story" }).click();
    await expect(open(page).getByRole("heading", { level: 2 }).first()).toBeVisible();
    // The first one opened by itself, so it was not read.
    const seen = () => page.evaluate(() => localStorage.getItem("goody.seen") ?? "");
    await page.getByRole("link", { name: "Village clinic opens its doors" }).click();
    await expect(open(page).getByRole("heading", { name: "Village clinic opens its doors" })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(seen).toContain("2");
    await open(page).getByRole("button", { name: /^Follow(ing| story)?: Village clinic opens its doors/ }).click();
    await expect(open(page).getByRole("button", { name: /^Follow(ing| story)?: Village clinic opens its doors/ })).toHaveAttribute("aria-pressed", "true");
    await fills(page);

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-view", "list");
    await expect(open(page).getByRole("heading", { level: 2 }).first()).toBeVisible();
    await view(page).getByRole("link", { name: "Stories", exact: true }).click();
    await expect(open(page)).toBeHidden();
    // The one that was read is further down now.
    await page.getByRole("link", { name: "Sea turtle hatchlings return to a restored beach" }).click();
    await expect(page).toHaveURL(/\/story\/1$/);
  });

  test("turns the passport's front cover with its first page", async ({ page }) => {
    await page.goto("/passport");
    const cover = page.locator(".spread-board");
    const left = async () => (await cover.boundingBox())!.x - (await page.locator(".spread").boundingBox())!.x;
    const half = (await page.locator(".spread").boundingBox())!.width / 2;
    expect(await left()).toBeGreaterThan(half - 4);
    await page.getByRole("button", { name: "Next page" }).click();
    await expect.poll(left).toBeLessThan(0);
    await page.getByRole("button", { name: "Page before" }).click();
    await expect.poll(left).toBeGreaterThan(half - 4);
    await expect(page.getByRole("button", { name: "Open your passport" })).toBeVisible();
  });

  test("says when a story beside the list can't be loaded, and tries again", async ({ page }) => {
    let broken = true;
    await page.route("**/api/stories?story=*", (r) => (broken ? r.abort() : r.continue()));
    await page.addInitScript(() => localStorage.setItem("goody.view", "list"));
    await page.goto("/");
    await expect(open(page).getByText("We couldn't load this story")).toBeVisible();
    broken = false;
    await open(page).getByRole("button", { name: "Try again" }).click();
    await expect(open(page).getByRole("heading", { level: 2 }).first()).toBeVisible();
    await expect(open(page).getByText("We couldn't load this story")).toHaveCount(0);
  });

  test("opens a month beside the tree, which can still be used", async ({ page }) => {
    await page.goto("/house");
    const tree = page.locator(".climb > :not([inert])");
    await tree.getByRole("button", { name: /^June: / }).click();
    const room = page.locator(".month:not([data-move^=from])");
    await expect(room).toHaveCount(1);
    await expect.poll(async () => (await room.boundingBox())!.x).toBe(1440 - 390);
    await tree.getByRole("button", { name: /^May: / }).click();
    await expect(page.locator(".house-sign", { hasText: "May" })).toBeVisible();
    await page.getByRole("button", { name: "Close this month" }).click();
    await expect(page.locator(".month")).toHaveCount(0);
    await fills(page);
  });

  test("the hidden acorns stay with the tree, clear of the jar and of an open month", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("goody.acorns", JSON.stringify({ found: ["a", "b"], day: "", tried: [] })));
    // At the narrowest wide window, with the room pulled as far as it goes.
    for (const width of [1440, 1200, 1000]) {
      await page.setViewportSize({ width, height: 810 });
      await page.goto("/house?in=2027-06");
      await page.evaluate(() => document.querySelector<HTMLElement>(".house")!.style.setProperty("--room", "2000px"));
      const acorns = page.locator(".house-acorns");
      await expect(acorns).toHaveText("2 hidden acorns found");
      const edge = async (of: string) => (await page.locator(of).last().boundingBox())!;
      await expect.poll(async () => (await edge(".house-acorns")).x + (await edge(".house-acorns")).width).toBeLessThan((await edge(".month")).x);
      const jar = await edge(".house-jar");
      const count = await edge(".house-acorns");
      expect(count.x >= jar.x + jar.width || count.y + count.height <= jar.y).toBe(true);
    }
  });

  test("a month's room can be pulled wider, and stays that wide", async ({ page }) => {
    await page.goto("/house");
    await page.locator(".climb > :not([inert])").getByRole("button", { name: /^June: / }).click();
    const edge = page.getByRole("separator", { name: "Width of the room" });
    const wide = async () => (await page.locator(".month").boundingBox())!.width;
    await expect(edge).toHaveAttribute("aria-valuenow", "390");
    await expect.poll(async () => (await page.locator(".month").boundingBox())!.x).toBe(1440 - 390);
    const at = (await edge.boundingBox())!;
    await page.mouse.move(at.x + 15, 500);
    await page.mouse.down();
    await page.mouse.move(at.x - 185, 500, { steps: 5 });
    await page.mouse.up();
    await expect(edge).toHaveAttribute("aria-valuenow", "590");
    await expect.poll(wide).toBe(590);
    await page.reload();
    await expect.poll(wide).toBe(590);
    await edge.press("ArrowRight");
    await expect.poll(wide).toBe(530);
    // A click goes all the way, but the tree is never covered whole.
    await edge.click();
    await expect.poll(wide).toBeGreaterThan(700);
    expect(await wide()).toBeLessThan(900);
  });

  test("the passport is across from the jar, opens under the mouse, and a click goes in", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("goody.acorns", JSON.stringify({ found: ["a", "b"], day: "", tried: [] })));
    for (const at of ["/house", "/house?in=2027-06"]) {
      for (const width of [1440, 1000]) {
        await page.setViewportSize({ width, height: 700 });
        await page.goto(at);
        const spots = await Promise.all([".house-jar", ".house-passport", ".house-acorns"].map((of) => page.locator(of).boundingBox()));
        const [jar, book, acorns] = spots.map((s) => s!);
        expect(jar.x + jar.width).toBeLessThan(book.x);
        expect(acorns.y + acorns.height).toBeLessThan(book.y);
      }
    }
    await page.goto("/house");
    const passport = page.getByRole("link", { name: "Your passport" });
    const cover = () => passport.locator(".passport-small-cover").evaluate((e) => getComputedStyle(e).transform);
    expect(await cover()).toBe("none");
    await passport.hover();
    await expect.poll(cover).not.toBe("none");
    await passport.click();
    await expect(page).toHaveURL(/\/passport$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/house$/);
    await expect(passport.locator("svg")).toHaveCSS("opacity", "1");
  });

  test("the jar opens under the mouse, and a click goes in", async ({ page }) => {
    await page.goto("/house");
    const jar = page.getByRole("link", { name: "Your jar of good moments" });
    const lid = () => jar.locator(".jar-small-lid").evaluate((e) => getComputedStyle(e).transform);
    await expect(jar).toBeVisible();
    expect(await lid()).toBe("none");
    await page.evaluate(() => {
      const heard = window as unknown as { knocks: number };
      heard.knocks = 0;
      const { createOscillator } = BaseAudioContext.prototype;
      BaseAudioContext.prototype.createOscillator = function () {
        heard.knocks++;
        return createOscillator.call(this);
      };
    });
    await page.mouse.click(700, 400); // browsers stay silent until a first click
    await page.mouse.move(700, 300);
    const knocks = () => page.evaluate(() => (window as unknown as { knocks: number }).knocks);
    const before = await knocks();
    await jar.hover();
    await expect.poll(async () => (await knocks()) - before).toBe(2); // one thud, in two parts
    await expect.poll(lid).not.toBe("none");
    await jar.click();
    await expect(page).toHaveURL(/\/house\/jar$/);
    await page.getByRole("link", { name: "Back to the tree" }).click();
    await expect(page).toHaveURL(/\/house$/);
    await expect(jar.locator("svg")).toHaveCSS("opacity", "1");
  });

  test("has two views, and Reels leads to the list", async ({ page }) => {
    await page.goto("/reels?topic=health_medicine");
    await expect(page).toHaveURL(/\/\?topic=health_medicine$/);
    await expect(view(page).getByRole("link", { name: "List beside the story" })).toBeVisible();
    await expect(view(page).getByRole("link", { name: "Reels" })).toBeHidden();
  });

  test("the stories stay until the next ones are here", async ({ page }) => {
    await page.goto("/");
    const feed = page.locator(".sorted.feed");
    await expect(feed.getByRole("article").first()).toBeVisible();
    const before = await feed.getByRole("article").count();
    let letGo = () => {};
    const held = new Promise<void>((go) => (letGo = go));
    await page.route("**/api/stories?topic=health_medicine*", async (r) => {
      await held;
      await r.continue();
    });
    await page.getByRole("navigation", { name: "Topics" }).getByRole("link", { name: "Health" }).click();
    await expect(page.getByText("Loading stories", { exact: true })).toBeAttached();
    expect(await feed.getByRole("article").count()).toBe(before);
    letGo();
    await expect(page.getByText("Loading stories", { exact: true })).toHaveCount(0);
    await expect.poll(() => feed.getByRole("article").count()).toBeLessThan(before);
  });

  test("lays the passport open on two pages", async ({ page }) => {
    const stamps = ["GH", "JP", "IE", "CA"].map((country, i) => ({ country, story: i + 1, at: Date.parse("2026-12-01") }));
    await page.addInitScript((v) => localStorage.setItem("goody.stamps", v), JSON.stringify(stamps));
    await page.goto("/passport");
    const name = page.locator(".spread-name");
    await expect(name).toHaveText("Cover");
    await expect(page.getByRole("button", { name: "Page before" })).toBeDisabled();
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(name).toHaveText(/ and /);
    const first = await name.textContent();
    await page.keyboard.press("ArrowRight");
    await expect(name).not.toHaveText(first!);
    await page.keyboard.press("ArrowLeft");
    await expect(name).toHaveText(first!);
    await page.keyboard.press("ArrowLeft");
    await expect(name).toHaveText("Cover");
    await fills(page);
  });

  test("every page fits", async ({ page }) => {
    for (const path of ["/following", "/account", "/notifications", "/house/jar", "/story/1", "/about", "/privacy", "/cookies", "/terms", "/nothing-here"]) {
      await page.goto(path);
      await expect(menu(page)).toBeVisible();
      await fills(page);
    }
  });
});

test.describe("a tablet lying down", () => {
  test.use(lying);
  test("starts with the list beside the story", async ({ page }) => {
    await page.goto("/");
    await expect(open(page).getByRole("heading", { level: 2 }).first()).toBeVisible();
    await fills(page);
  });
});

test.describe("a tablet standing up", () => {
  test.use(standing);
  test("has columns and the menu at the bottom", async ({ page }) => {
    await page.goto("/");
    const bar = await menu(page).boundingBox();
    expect(bar!.width).toBe(820);
    expect(Math.round(bar!.y + bar!.height)).toBe(1180);
    await expect(menu(page).getByRole("link", { name: "Account" })).toBeVisible();
    await expect(view(page).getByRole("link", { name: "List beside the story" })).toBeHidden();
    const third = await page.getByRole("article").nth(2).boundingBox();
    const second = await page.getByRole("article").nth(1).boundingBox();
    expect(third!.x).toBeGreaterThan(second!.x);
    await fills(page);
  });
});

test("gives everything about one story", async ({ request }) => {
  const good = await request.get("/api/stories?story=1");
  expect((await good.json()).story.title).toBe("Sea turtle hatchlings return to a restored beach");
  expect((await request.get("/api/stories?story=999999")).status()).toBe(404);
  expect((await request.get("/api/stories?story=1,2")).status()).toBe(400);
});

test("the tree makes way for a month and comes back without a gap beside it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/house");
  const left = () => page.locator(".place-tree").evaluate((e) => e.getBoundingClientRect().left - e.parentElement!.getBoundingClientRect().left);
  expect(await left()).toBe(0);
  await page.locator('.climb > :not([inert]) [data-room$="-05"]').click();
  await expect.poll(left).toBe(-195);
  await page.waitForTimeout(400);
  const gap = page.evaluate(
    () =>
      new Promise<number>((done) => {
        let widest = -Infinity;
        const look = () => {
          const room = document.querySelector(".month");
          if (!room) return done(widest);
          const tree = document.querySelector(".place-tree")!;
          widest = Math.max(widest, room.getBoundingClientRect().left - tree.getBoundingClientRect().right);
          requestAnimationFrame(look);
        };
        look();
      }),
  );
  await page.getByRole("button", { name: "Close this month" }).click();
  expect(await gap).toBeLessThan(12);
  await expect.poll(left).toBe(0);
});
