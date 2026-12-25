import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";

const DB = "http://localhost:3101";
const someone = () => `t${randomUUID().slice(0, 8)}@example.com`;
const cards = (page: Page) => page.getByRole("article");
const saved = (page: Page) => page.getByText("Your stories are saved in your account");

async function signIn(page: Page, email: string) {
  await page.goto("/account");
  await page.getByRole("checkbox", { name: /13 or older/ }).check();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByLabel("Someone else").fill(email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(saved(page)).toBeVisible();
}
async function follow(page: Page, id: number) {
  await page.goto(`/story/${id}`);
  const button = page.getByRole("button", { name: /^Follow(ing| story)?: / });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}
const otherPhone = async (browser: Browser) => (await browser.newContext()).newPage();
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);

test("what a device had moves into the account and shows up on another one", async ({ page, browser }) => {
  const email = someone();
  await follow(page, 2);
  await signIn(page, email);
  await expect(page.getByText(email)).toBeVisible();

  const second = await otherPhone(browser);
  await signIn(second, email);
  await second.goto("/following");
  await expect(cards(second)).toHaveCount(1);
  await expect(cards(second)).toContainText("Village clinic");
  await expect(second.getByText("Saved in your account.")).toBeVisible();

  // A follow and an unfollow made later travel too.
  await follow(second, 1);
  await second.goto("/story/2");
  await second.getByRole("button", { name: /^Follow(ing| story)?: / }).click();
  await second.goto("/account");
  await expect(saved(second)).toBeVisible();
  await expect.poll(() => stored(second, "goody.outbox")).toBe('{"follow":{},"seen":[],"stamps":[],"settings":false,"keep":{},"acorns":[]}');
  await page.goto("/following");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText("Sea turtle");
  await second.context().close();
});

test("signing out leaves nothing behind for the next person", async ({ page }) => {
  const [ada, ben] = [someone(), someone()];
  await follow(page, 2);
  await signIn(page, ada);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /session|account|outbox|taste/.test(k)))).toEqual([]);
  await page.goto("/following");
  await expect(page.getByText("You aren't following any stories yet")).toBeVisible();

  await signIn(page, ben);
  await page.goto("/following");
  await expect(page.getByText("You aren't following any stories yet")).toBeVisible();
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await signIn(page, ada);
  await page.goto("/following");
  await expect(cards(page)).toContainText("Village clinic");
});

test("changes made while the database can't be reached are sent later, and signing out warns", async ({ page }) => {
  const email = someone();
  await signIn(page, email);
  await page.route(`${DB}/rest/v1/rpc/**`, (r) => r.abort());
  await follow(page, 2);
  await page.goto("/account");
  await expect(page.getByText("Some changes aren't saved yet")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("If you sign out now, they're lost")).toBeVisible();
  await page.getByRole("button", { name: "Stay signed in" }).click();
  await page.unroute(`${DB}/rest/v1/rpc/**`);
  await page.reload();
  await expect(saved(page)).toBeVisible();
  await page.goto("/following");
  await expect(cards(page)).toContainText("Village clinic");
});

test("deleting an account asks first, then erases it", async ({ page }) => {
  const email = someone();
  await follow(page, 2);
  await signIn(page, email);
  await page.getByRole("button", { name: "Delete my account" }).click();
  const sheet = page.getByRole("dialog", { name: "Delete your account?" });
  await sheet.getByRole("button", { name: "Keep it" }).click();
  await expect(sheet).toBeHidden();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await sheet.getByRole("button", { name: "Delete it all" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await signIn(page, email);
  await page.goto("/following");
  await expect(page.getByText("You aren't following any stories yet")).toBeVisible();
});

test("stopping at Google's page, a strange answer and a missing setup all say what happened", async ({ page }) => {
  await page.goto("/account");
  await page.getByRole("checkbox", { name: /13 or older/ }).check();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("You're not signed in")).toBeVisible();
  // An answer this browser never asked for is turned down without being sent anywhere.
  const sent: string[] = [];
  page.on("request", (r) => r.url().includes("/token") && sent.push(r.url()));
  await page.goto("/account");
  await page.goto("/account/signed-in#state=theirs&id_token=theirs");
  await expect(page.getByText("That sign-in didn't work")).toBeVisible();
  await expect(page).toHaveURL(/signed-in$/);
  expect(sent).toEqual([]);
  await page.route(`${DB}/auth/v1/settings`, (r) => r.fulfill({ json: { external: { google: false } } }));
  await page.goto("/account");
  await page.getByRole("checkbox", { name: /13 or older/ }).check();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("Sign-in isn't switched on yet")).toBeVisible();
});

test("settings work without an account, last, and travel with one", async ({ page, browser }) => {
  await page.goto("/account");
  await page.getByText("Dark", { exact: true }).click();
  await page.getByRole("switch", { name: "Sounds" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("switch", { name: "Sounds" })).toHaveAttribute("aria-checked", "false");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe("rgb(18, 26, 21)");
  await page.getByText("Auto", { exact: true }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  const email = someone();
  await page.getByText("Dark", { exact: true }).click();
  await signIn(page, email);
  const second = await otherPhone(browser);
  await signIn(second, email);
  await expect(second.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(second.getByRole("switch", { name: "Sounds" })).toHaveAttribute("aria-checked", "false");
  await second.context().close();
});

test("readers without an account download no sign-in code and send nothing about themselves", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url()));
  await follow(page, 2);
  await page.goto("/account");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  // The follow asks how many others follow the story, and whether Goody can notify. Neither says anything about the reader.
  const [key, others] = ["push_key", "other_followers"].map((name) => `${DB}/rest/v1/rpc/${name}`);
  expect(asked.filter((u) => u.startsWith(DB)).sort()).toEqual([others, key]);
});

test("pages refuse scripts and connections from elsewhere", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  for (const path of ["/", "/reels", "/following", "/story/2", "/account", "/about", "/privacy", "/cookies", "/terms", "/numbers"]) await page.goto(path);
  expect(problems).toEqual([]);
  expect(await page.evaluate(() => fetch("https://example.com").then(() => "sent", () => "refused"))).toBe("refused");
});

/** Chrome's own event, which a test browser never sends. */
const offer = (page: Page) =>
  page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(Object.assign(e, { prompt: async () => {}, userChoice: Promise.resolve({ outcome: "accepted" }) }));
  });

test("the offer to add Goody comes up early, and a no is final", async ({ page }) => {
  await page.goto("/");
  await offer(page);
  await page.getByRole("button", { name: "No thanks" }).click({ timeout: 10_000 });
  await expect(page.getByText("You can add it any time in your account settings")).toBeVisible();
  await page.reload();
  await offer(page);
  await page.waitForTimeout(5000);
  await expect(page.getByText("Keep Goody on your phone?")).toHaveCount(0);
  await page.goto("/account");
  await offer(page);
  await page.getByRole("button", { name: "Add Goody to your phone" }).click();
});

test("the offer stays away after the first two visits", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("goody.visits", "2"));
  await page.goto("/");
  await offer(page);
  await page.waitForTimeout(5000);
  await expect(page.getByText("Keep Goody on your phone?")).toHaveCount(0);
});

test.describe("on an iPhone", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1" });
  test("adding Goody shows the steps", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add Goody" }).click({ timeout: 10_000 });
    await expect(page.getByRole("dialog").getByText("Scroll down and tap Add to Home Screen")).toBeVisible();
  });
});

test("the phone gets what it needs to install Goody", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "Goody", display: "standalone", start_url: "/" });
  for (const { src } of manifest.icons) expect((await request.get(src)).headers()["content-type"]).toBe("image/png");
});

test("the privacy page says how to reach us", async ({ page }) => {
  await page.goto("/account");
  await page.getByRole("link", { name: "Privacy: what we keep and why" }).click();
  await expect(page.getByRole("link", { name: "hello@example.com" })).toHaveAttribute("href", "mailto:hello@example.com");
});

test("the account has a tab, and the notifications a bell at the top right of Discover only", async ({ page }) => {
  const menu = page.getByRole("navigation", { name: "Main" });
  const bell = page.getByRole("link", { name: "Notifications", exact: true });
  for (const path of ["/following", "/house", "/account"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(bell).toHaveCount(0);
  }
  for (const path of ["/", "/reels"]) {
    await page.goto(path);
    await expect(menu.getByRole("link")).toHaveText(["Discover", "Following", "House", "Account"]);
    await bell.click();
    await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
    // The tab leads back out.
    await expect(menu.locator("[aria-current=page]")).toHaveText("Discover");
    await menu.getByRole("link", { name: "Discover" }).click();
    await expect(page).toHaveURL(path === "/" ? /\/$/ : /\/reels$/);
    await menu.getByRole("link", { name: "Account" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
  }
  // It sits just left of the view switch, also on a narrow phone, and nothing is squeezed out.
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/", "/reels?topic=health_medicine&place=KE"]) {
    await page.goto(path);
    const box = (await bell.boundingBox())!;
    const views = (await page.getByRole("navigation", { name: "View" }).boundingBox())!;
    expect(views.x - (box.x + box.width)).toBe(8);
    expect(views.x + views.width).toBeLessThanOrEqual(344);
  }
});

test("stamps move into the account, reach another phone, and leave with the sign-out", async ({ page, browser }) => {
  const email = someone();
  const stamps = async (p: Page) => (JSON.parse((await stored(p, "goody.stamps")) ?? "[]") as { country: string; story: number }[]).map((s) => `${s.country} ${s.story}`).sort();
  await page.goto("/story/2");
  await expect(page.getByText("Kenya is in your passport")).toBeVisible({ timeout: 8000 });
  await signIn(page, email);

  const second = await otherPhone(browser);
  await signIn(second, email);
  expect(await stamps(second)).toEqual(["KE 2"]);
  // One earned while signed in travels too.
  await second.goto("/story/1");
  await expect(second.getByText("Your 2nd stamp, and your first from North America.")).toBeVisible({ timeout: 8000 });
  await expect.poll(() => stored(second, "goody.outbox")).toContain('"stamps":[]');
  await page.reload();
  await expect.poll(() => stamps(page)).toEqual(["CR 1", "KE 2"]);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  expect(await stamps(page)).toEqual([]);

  // Someone else on the same phone starts with an empty passport.
  await signIn(page, someone());
  expect(await stamps(page)).toEqual([]);
});

test("the treehouse moves into the account, reaches another phone, and leaves with the sign-out", async ({ page, browser }) => {
  const email = someone();
  const has = async (p: Page) => {
    const kept = JSON.parse((await stored(p, "goody.kept")) ?? "[]") as { id: number; day: string }[];
    const acorns = JSON.parse((await stored(p, "goody.acorns")) ?? '{"found":[]}') as { found: string[] };
    return [kept.map((k) => `${k.id} ${k.day}`).sort(), acorns.found];
  };
  await page.goto("/account");
  await page.evaluate(() => {
    localStorage.setItem("goody.kept", '[{"id":2,"day":"2026-12-20"},{"id":1,"day":"2026-12-19"}]');
    localStorage.setItem("goody.acorns", '{"found":["2026-12-22"],"day":"2026-12-22","tried":[1]}');
  });
  await signIn(page, email);

  // Another phone has kept one of them too, earlier, and found an acorn of its own.
  const second = await otherPhone(browser);
  await second.goto("/account");
  await second.evaluate(() => {
    localStorage.setItem("goody.kept", '[{"id":2,"day":"2026-12-18"}]');
    localStorage.setItem("goody.acorns", '{"found":["2026-12-22","2026-12-23"],"day":"","tried":[]}');
  });
  await signIn(second, email);
  expect(await has(second)).toEqual([["1 2026-12-19", "2 2026-12-18"], ["2026-12-22", "2026-12-23"]]);
  await page.reload();
  await expect.poll(() => has(page)).toEqual([["1 2026-12-19", "2 2026-12-18"], ["2026-12-22", "2026-12-23"]]);

  // Later changes travel too: one is kept, and taken out again.
  const ids = async (p: Page) => (await has(p))[0].map((k) => k.split(" ")[0]);
  await page.goto("/story/124");
  for (const now of [["1", "124", "2"], ["1", "2"]]) {
    await page.getByRole("button", { name: /^(Keep|Kept)/ }).first().click();
    await expect.poll(() => ids(page)).toEqual(now);
    await expect.poll(() => stored(page, "goody.outbox")).toContain('"keep":{}');
    await second.reload();
    await expect.poll(() => ids(second)).toEqual(now);
  }

  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  expect(await has(page)).toEqual([[], []]);
  await signIn(page, someone());
  expect(await has(page)).toEqual([[], []]);
  await second.context().close();
});

test("a database that can't save the treehouse yet leaves it on the device", async ({ page }) => {
  await page.route(/\/rest\/v1\/(kept_stories|found_acorns|rpc\/merge_(keeps|acorns))/, (r) => r.fulfill({ status: 404, body: "{}", headers: { "access-control-allow-origin": "*" } }));
  await page.goto("/account");
  await page.evaluate(() => localStorage.setItem("goody.kept", '[{"id":2,"day":"2026-12-20"}]'));
  await signIn(page, someone());
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  expect(await stored(page, "goody.kept")).toContain('"id":2');
});

test("signing in needs a yes to the terms, and asks Google for the email address only", async ({ page }) => {
  await page.goto("/account");
  const box = page.getByRole("checkbox", { name: "I'm 13 or older, and I agree to the terms." });
  const button = page.getByRole("button", { name: "Continue with Google" });
  await button.press("Enter");
  await expect(page.getByText("Please tick this box first.")).toBeVisible();
  await expect(box).toBeFocused();
  await expect(page).toHaveURL(/\/account$/);
  await page.keyboard.press("Space");
  await expect(page.getByText("Please tick this box first.")).toHaveCount(0);
  await button.press("Enter");
  await expect(page).toHaveURL(/\/google\?/);
  expect(new URL(page.url()).searchParams.get("scope")).toBe("openid email");
});

test("the small print can be reached from the stories and from every page of it", async ({ page }) => {
  for (const path of ["/", "/about", "/privacy", "/cookies", "/terms"]) {
    await page.goto(path);
    const links = page.getByRole("navigation", { name: "About this site" }).getByRole("link");
    await expect(links).toHaveText(["About Goody", "Privacy", "Cookies", "Terms"]);
  }
  await page.goto("/about");
  await expect(page.getByRole("link", { name: /GDELT Project/ }).first()).toHaveAttribute("href", "https://www.gdeltproject.org/");
});

test.describe("counting visits", () => {
  const asked = (page: Page) => {
    const urls: string[] = [];
    page.on("request", (r) => r.url().includes("/rpc/count_visit") && urls.push(r.url()));
    return urls;
  };
  /** Looks like a reader's own browser. What it sends stays out of the totals that another test adds up. */
  const real = async (page: Page) => {
    await page.route(`${DB}/rest/v1/rpc/count_*`, (r) => r.fulfill({ status: 204 }));
    await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { value: false }));
  };
  const counted = (page: Page) => page.getByRole("switch", { name: "Count my visits" });

  test("can be turned off, which forgets what was kept for it", async ({ page }) => {
    await real(page);
    await page.addInitScript(() => localStorage.getItem("goody.uncounted") ?? localStorage.setItem("goody.uncounted", "0"));
    const urls = asked(page);
    await page.goto("/cookies");
    await expect.poll(() => urls.length, { timeout: 8000 }).toBe(1);
    await expect(counted(page)).toHaveAttribute("aria-checked", "true");
    await counted(page).click();
    await expect(counted(page)).toHaveAttribute("aria-checked", "false");
    await expect.poll(() => stored(page, "goody.count")).toBeNull();
    await page.reload();
    await page.waitForTimeout(3500);
    expect(urls).toHaveLength(1);
    await expect(counted(page)).toHaveAttribute("aria-checked", "false");
  });

  test.describe("in Berlin", () => {
    test.use({ timezoneId: "Europe/Berlin" });
    test("is off until the reader turns it on", async ({ page }) => {
      await real(page);
      const urls = asked(page);
      await page.goto("/cookies");
      await page.waitForTimeout(3500);
      expect(urls).toEqual([]);
      expect(await stored(page, "goody.count")).toBeNull();
      await expect(counted(page)).toHaveAttribute("aria-checked", "false");
      await counted(page).click();
      await expect(counted(page)).toHaveAttribute("aria-checked", "true");
      await page.reload();
      await expect.poll(() => urls.length, { timeout: 8000 }).toBe(1);
    });
  });
});

test("an answer the Android app asked for goes on to the app, and this browser keeps none of it", async ({ page }) => {
  await page.goto("/account/signed-in#state=app.one&id_token=a.b-c&authuser=0");
  const open = page.getByRole("link", { name: "Open Goody" });
  await expect(open).toHaveAttribute(
    "href",
    "intent://signed-in?state=app.one&id_token=a.b-c#Intent;scheme=goody;package=app.goodynews.reader.nativeapp;end",
  );
  expect(page.url()).not.toContain("id_token");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /session|account/.test(k)))).toEqual([]);
});
