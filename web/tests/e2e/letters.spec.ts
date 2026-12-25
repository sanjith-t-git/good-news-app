import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";

// The jar of good moments with an account. How it works without one is in jar.spec.ts.

const DB = "http://localhost:3101";
const someone = () => `l${randomUUID().slice(0, 8)}@example.com`;
const saved = (page: Page) => page.getByText("Your stories are saved in your account");
const otherPhone = async (browser: Browser) => (await browser.newContext()).newPage();
const texts = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem("goody.moments") ?? "[]") as { text: string }[]).map((m) => m.text).sort());
const unsent = (page: Page) => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("goody.moments.outbox") ?? "{}") as object).length);
const kept = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("goody.moments") && localStorage.getItem(k) !== "[]"));

async function signIn(page: Page, email: string) {
  await page.goto("/account");
  await page.getByRole("checkbox", { name: /13 or older/ }).check();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByLabel("Someone else").fill(email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(saved(page)).toBeVisible();
}
async function signOut(page: Page) {
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
}
async function write(page: Page, text: string) {
  if (!page.url().endsWith("/house/jar")) await page.goto("/house/jar");
  await page.getByRole("button", { name: "Add a letter" }).click();
  const sheet = page.getByRole("dialog", { name: "Something good" });
  await sheet.getByLabel("What good thing happened?").fill(text);
  await sheet.getByRole("button", { name: "Drop it in the jar" }).click();
  await expect(sheet).toBeHidden();
}
async function open(page: Page) {
  await page.getByRole("button", { name: "Surprise me" }).click();
  await page.getByRole("dialog", { name: "A good moment" }).getByRole("button", { name: "Change" }).click();
  return page.getByRole("dialog", { name: "Change it" });
}

test("letters move into the account, and new, changed and removed ones reach another phone", async ({ page, browser }) => {
  const email = someone();
  await write(page, "Pancakes with Ana");
  await signIn(page, email);
  const second = await otherPhone(browser);
  await signIn(second, email);
  expect(await texts(second)).toEqual(["Pancakes with Ana"]);
  await second.goto("/house/jar");
  await expect(second.getByText("1 good moment", { exact: true })).toBeVisible();
  await expect(second.locator("[data-letter]")).toHaveCount(1);

  const sheet = await open(second);
  await expect(sheet.getByText("Only you can open this. It's saved in your account.")).toBeVisible();
  await sheet.getByLabel("What good thing happened?").fill("Waffles with Ana");
  await sheet.getByRole("button", { name: "Save the change" }).click();
  await expect.poll(() => unsent(second)).toBe(0);
  await page.goto("/house/jar");
  await expect.poll(() => texts(page)).toEqual(["Waffles with Ana"]);

  // One taken out here is gone there, and doesn't come back.
  await page.getByRole("button", { name: "Surprise me" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Yes, remove it" }).click();
  await expect.poll(() => texts(page)).toEqual([]);
  await write(page, "Snow");
  await expect.poll(() => unsent(page)).toBe(0);
  await second.reload();
  await expect.poll(() => texts(second)).toEqual(["Snow"]);
  await page.reload();
  await expect(page.getByText("1 good moment", { exact: true })).toBeVisible();
  await second.context().close();
});

test("signing out takes the letters along, and nobody else on this phone gets them", async ({ page }) => {
  const [ada, ben] = [someone(), someone()];
  await write(page, "Only for Ada");
  await signIn(page, ada);
  await signOut(page);
  expect(await kept(page)).toEqual([]);
  await page.goto("/house/jar");
  await expect(page.getByText("Nothing in it yet")).toBeVisible();
  await signIn(page, ben);
  expect(await texts(page)).toEqual([]);
  await write(page, "Only for Ben");
  await signOut(page);
  await signIn(page, ada);
  expect(await texts(page)).toEqual(["Only for Ada"]);
});

test("a letter written while the database can't be reached is sent later, and signing out warns", async ({ page, browser }) => {
  const email = someone();
  await signIn(page, email);
  await page.route(`${DB}/rest/v1/rpc/merge_moments`, (r) => r.abort());
  await write(page, "Written in a tunnel");
  await page.goto("/account");
  await expect(page.getByText("Some changes aren't saved yet")).toBeVisible();
  expect(await texts(page)).toEqual(["Written in a tunnel"]);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("If you sign out now, they're lost")).toBeVisible();
  await page.getByRole("button", { name: "Stay signed in" }).click();
  await page.unroute(`${DB}/rest/v1/rpc/merge_moments`);
  await page.reload();
  await expect(saved(page)).toBeVisible();
  const second = await otherPhone(browser);
  await signIn(second, email);
  expect(await texts(second)).toEqual(["Written in a tunnel"]);
  await second.context().close();
});

test("after a sign-in that ended by itself, an unsent letter waits for its writer", async ({ page }) => {
  const [ada, ben] = [someone(), someone()];
  await signIn(page, ada);
  await page.route(`${DB}/rest/v1/rpc/merge_moments`, (r) => r.abort());
  await write(page, "Not sent yet");
  await page.evaluate(() => localStorage.removeItem("goody.session"));
  await page.reload();
  await expect(page.getByText("Nothing in it yet")).toBeVisible();
  await page.unroute(`${DB}/rest/v1/rpc/merge_moments`);
  await signIn(page, ben);
  expect(await texts(page)).toEqual([]);
  await signOut(page);
  await signIn(page, ada);
  expect(await texts(page)).toEqual(["Not sent yet"]);
  expect(await unsent(page)).toBe(0);
});

test("while the database doesn't know letters yet, they stay on the device and the rest is saved", async ({ page }) => {
  const missing = /\/rest\/v1\/(rpc\/merge_moments|good_moments)/;
  await page.route(missing, (r) => r.fulfill({ status: 404, json: { code: "PGRST202" }, headers: { "access-control-allow-origin": "*" } }));
  const email = someone();
  await write(page, "Early bird");
  await signIn(page, email);
  await page.goto("/house/jar");
  const sheet = await open(page);
  await expect(sheet.getByText("It stays on this device.")).toBeVisible();
  await signOut(page);
  expect(await texts(page)).toEqual(["Early bird"]);
  await signIn(page, email);
  // Once it does, a device that is signed in already moves its letters without being asked.
  await page.unroute(missing);
  await page.reload();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("goody.moments.account"))).not.toBeNull();
  await signOut(page);
  expect(await texts(page)).toEqual([]);
  await signIn(page, email);
  expect(await texts(page)).toEqual(["Early bird"]);
});

test("half an emoji in an older letter doesn't keep the jar from being saved", async ({ page }) => {
  const bodies: string[] = [];
  page.on("request", (r) => r.url().endsWith("/merge_moments") && bodies.push(r.postData() ?? ""));
  await page.addInitScript(() => {
    if (localStorage.getItem("goody.moments")) return;
    const id = "aaaaaaaa-0000-4000-8000-000000000000";
    localStorage.setItem("goody.moments", JSON.stringify([{ id, day: "2026-12-20", text: "Soup \ud83e", more: "", picture: "cocoa", look: 0, at: 1 }]));
  });
  await signIn(page, someone());
  expect(await texts(page)).toEqual(["Soup"]);
  expect(bodies.join()).not.toContain("\\ud83e");
});

test("a letter in the reader's hand can be taken out on another phone without getting in the way", async ({ page, browser }) => {
  const email = someone();
  await write(page, "Here and there");
  await write(page, "Stays");
  await signIn(page, email);
  const second = await otherPhone(browser);
  await signIn(second, email);
  await page.goto("/house/jar");
  await page.getByRole("button", { name: "Surprise me" }).click();
  const held = page.getByRole("dialog", { name: "A good moment" });
  await expect(held).toBeVisible();
  const text = await held.locator(".letter-text").innerText();
  // The other phone takes that one out, and this one hears of it.
  await second.evaluate((t) => {
    const all = JSON.parse(localStorage.getItem("goody.moments")!) as { id: string; text: string; at: number }[];
    const m = all.find((o) => o.text === t)!;
    localStorage.setItem("goody.moments.outbox", JSON.stringify({ [m.id]: { id: m.id, gone: true, at: Date.now() } }));
  }, text);
  await second.reload();
  await expect.poll(() => texts(second)).toHaveLength(1);
  await expect.poll(() => unsent(second)).toBe(0);
  // Nothing new is fetched within a minute of the last time, unless something is waiting here.
  await page.evaluate(() => {
    const real = Date.now;
    Date.now = () => real() + 61_000;
    window.dispatchEvent(new Event("online"));
  });
  await expect(held).toHaveCount(0);
  await expect(page.getByText("1 good moment", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect(held).toBeVisible();
  await second.context().close();
});
