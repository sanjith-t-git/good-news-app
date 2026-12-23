import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const DB = "http://localhost:3101";
type Device = { p_endpoint: string; p_story_ids: number[]; p_quiet_start: number; p_quiet_end: number; p_max_per_day: number; p_time_zone: string; email: string | null };

/** The browser's push service needs the internet, so its part is played here. The rest is real. */
async function pretendPush(page: Page) {
  const endpoint = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`;
  await page.addInitScript((address) => {
    type Made = { key: number[] } | null;
    const read = (): Made => JSON.parse(localStorage.getItem("test.push") ?? "null");
    const sub = (made: NonNullable<Made>) => ({
      options: { applicationServerKey: new Uint8Array(made.key).buffer },
      toJSON: () => ({ endpoint: address, keys: { p256dh: "B".repeat(87), auth: "s".repeat(22) } }),
      unsubscribe: async () => (localStorage.removeItem("test.push"), true),
    });
    PushManager.prototype.getSubscription = async () => {
      const made = read();
      return made && (sub(made) as unknown as PushSubscription);
    };
    PushManager.prototype.subscribe = async (options) => {
      const made = { key: [...(options!.applicationServerKey as Uint8Array)] };
      localStorage.setItem("test.push", JSON.stringify(made));
      return sub(made) as unknown as PushSubscription;
    };
  }, endpoint);
  const device = async () =>
    ((await (await fetch(`${DB}/devices`)).json()) as Device[]).find((d) => d.p_endpoint === endpoint) ?? null;
  return { device, stories: async () => (await device())?.p_story_ids ?? null };
}
const follow = async (page: Page, id: number) => {
  await page.goto(`/story/${id}`);
  await page.getByRole("button", { name: /^Follow(ing| story)?: / }).click();
};
const question = (page: Page) => page.getByText("Hear when this story moves?");
const bell = (page: Page) => page.getByRole("button", { name: /^Notifications for this story/ });
const toggle = (page: Page) => page.getByRole("switch", { name: "Alerts on this device" });

test.describe("a browser that allows notifications", () => {
  test.use({ permissions: ["notifications"], timezoneId: "America/Chicago" });

  test("the first follow asks, and the device then hears about followed stories", async ({ page }) => {
    const { device, stories } = await pretendPush(page);
    await page.goto("/story/2");
    await expect(question(page)).toHaveCount(0);
    await page.getByRole("button", { name: /^Follow(ing| story)?: / }).click();
    await page.getByRole("button", { name: "Tell me" }).click();
    await expect(page.getByText("Done. We'll tell you when this story moves.")).toBeVisible();
    expect(await device()).toMatchObject({ p_story_ids: [2], p_time_zone: "America/Chicago", p_quiet_start: 22, p_quiet_end: 8, p_max_per_day: 3, email: null });

    await follow(page, 1);
    await expect.poll(stories).toEqual([1, 2]);
    await expect(question(page)).toHaveCount(0);

    // Muted stories stay followed but are no longer reported.
    await bell(page).click();
    await expect(bell(page)).toHaveAttribute("aria-pressed", "false");
    await expect.poll(stories).toEqual([2]);
    await page.goto("/following");
    await expect(bell(page)).toHaveCount(2);
    await page.getByRole("button", { name: /^Notifications for this story: Sea turtle/ }).click();
    await expect.poll(stories).toEqual([1, 2]);
    await page.getByRole("button", { name: /^Follow(ing| story)?: Village clinic/ }).click();
    await expect.poll(stories).toEqual([1]);
  });

  test("the settings hold quiet hours and a daily limit, and switch it all off", async ({ page }) => {
    const { device } = await pretendPush(page);
    await page.goto("/notifications");
    await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
    await page.getByLabel("Quiet from", { exact: true }).selectOption("21");
    await page.getByLabel("Quiet until").selectOption("9");
    await page.getByText("5", { exact: true }).click();
    await expect.poll(device).toMatchObject({ p_quiet_start: 21, p_quiet_end: 9, p_max_per_day: 5 });
    await page.reload();
    await expect(page.getByLabel("Quiet until")).toHaveValue("9");
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra).toBe(0);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
    await expect.poll(device).toBeNull();
    await follow(page, 2);
    await expect(bell(page)).toHaveCount(0);
  });

  test("a no is final, and leaves the settings to change it", async ({ page }) => {
    await pretendPush(page);
    await follow(page, 2);
    await question(page).waitFor();
    await page.getByRole("button", { name: "No thanks" }).click();
    await expect(page.getByText("You can turn them on any time")).toBeVisible();
    await follow(page, 1);
    await page.waitForTimeout(800);
    await expect(question(page)).toHaveCount(0);
  });

  test("the device goes with the account while signed in, and lets go after", async ({ page }) => {
    const { device } = await pretendPush(page);
    const email = `t${randomUUID().slice(0, 8)}@example.com`;
    await follow(page, 2);
    await page.getByRole("button", { name: "Tell me" }).click();
    await expect.poll(device).toMatchObject({ p_story_ids: [2], email: null });
    await page.goto("/account");
    await page.getByRole("checkbox", { name: /13 or older/ }).check();
    await page.getByRole("button", { name: "Continue with Google" }).click();
    await page.getByLabel("Someone else").fill(email);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect.poll(device).toMatchObject({ p_story_ids: [2], email });
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect.poll(device).toMatchObject({ p_story_ids: [], email: null });
  });

  test("a message shows up as a notification of the story", async ({ page, context }) => {
    await pretendPush(page);
    await page.goto("/notifications");
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
    const cdp = await context.newCDPSession(page);
    const registration = new Promise<string>((found) => {
      cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations[0] && found(registrations[0].registrationId));
    });
    await cdp.send("ServiceWorker.enable");
    const send = async (data: string) => cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(page.url()).origin, registrationId: await registration, data });
    // What the worker shows is noted down here. Asking for it afterwards depends on the computer's own
    // notification center, which several browsers at once share.
    type Shown = { title: string; body: string; tag?: string; url: string };
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await worker.evaluate(() => {
      const notes: unknown[] = [];
      const scope = self as unknown as { registration: ServiceWorkerRegistration; notes: unknown[] };
      scope.notes = notes;
      scope.registration.showNotification = async (title, options) => {
        notes.push({ title, body: options!.body, tag: options!.tag, url: options!.data.url });
      };
    });
    const shown = () => worker.evaluate(() => (self as unknown as { notes: Shown[] }).notes);
    const cub = { title: "🐾 Bear cub", body: "It was found", tag: "story-2", navigate: "https://goody-news.vercel.app/story/2" };
    await send(JSON.stringify({ web_push: 8030, notification: cub }));
    await expect.poll(shown).toEqual([{ title: cub.title, body: cub.body, tag: cub.tag, url: cub.navigate }]);
    // Nonsense still shows something, because browsers stop sites whose messages show nothing.
    await send("not json");
    await expect.poll(async () => (await shown())[1]).toEqual({ title: "Goody", body: "A story you follow has moved.", tag: undefined, url: "/following" });
  });
});

test("an iPhone is shown the way to the home screen first", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1", viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  await page.addInitScript(() => {
    delete (window as { PushManager?: unknown }).PushManager;
  });
  await follow(page, 2);
  await page.getByRole("button", { name: "Show me how" }).click();
  await expect(page.getByRole("dialog", { name: "Add Goody to your phone" })).toBeVisible();
  await page.goto("/notifications");
  await expect(page.getByText("Your iPhone allows them once Goody is on your home screen.")).toBeVisible();
  await context.close();
});

test("a site that can't send yet doesn't offer anything", async ({ page }) => {
  await page.route("**/rpc/push_key", (route) => route.fulfill({ status: 404, body: "{}" }));
  await follow(page, 2);
  await page.waitForTimeout(800);
  await expect(question(page)).toHaveCount(0);
  await page.goto("/notifications");
  await expect(page.getByRole("heading", { name: "Updates", exact: true })).toBeVisible();
  await expect(page.getByText("Alerts on this device")).toHaveCount(0);
});

test.describe("asking the browser again", () => {
  /** The browser's question, answered in turn by what is given here. */
  const answers = (page: Page, now: string, ...given: string[]) =>
    page.addInitScript(
      ([first, rest]) => {
        let permission = first as string;
        const left = [...(rest as string[])];
        const w = window as unknown as { asked: number };
        w.asked = 0;
        Object.defineProperty(Notification, "permission", { get: () => permission });
        Notification.requestPermission = async () => {
          w.asked++;
          return (permission = left.shift() ?? permission) as NotificationPermission;
        };
      },
      [now, given] as const,
    );
  const asked = (page: Page) => page.evaluate(() => (window as unknown as { asked: number }).asked);

  test("someone who missed the question gets it again with a tap", async ({ page }) => {
    await answers(page, "default", "default", "granted");
    const { device } = await pretendPush(page);
    await page.goto("/");
    await page.getByRole("link", { name: "Notifications", exact: true }).click();
    await toggle(page).click();
    await expect(page.getByText("They stay off for now. Tap to be asked again.")).toBeVisible();
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
    expect(await asked(page)).toBe(2);
    await expect.poll(device).not.toBeNull();
  });

  test("someone who blocked it is shown how to allow it", async ({ page }) => {
    await answers(page, "denied");
    await page.goto("/notifications");
    await expect(page.getByText("your browser won't let us ask again")).toBeVisible();
    await expect(page.getByLabel("Alerts on this device").getByRole("listitem")).toHaveCount(3);
    await expect(toggle(page)).toHaveCount(0);
  });
});

test("a red dot leads to what is new in followed stories, without any permission", async ({ page }) => {
  let more = false;
  await page.route("**/api/stories?news=*", async (route) => {
    const answer = await (await route.fetch()).json();
    if (more) answer.news.unshift({ ...answer.news[0], id: 99, text: "The beach is full of turtles", at: new Date().toISOString() });
    await route.fulfill({ json: answer });
  });
  const dot = page.getByRole("link", { name: "Notifications, with something new" });
  await page.goto("/story/1");
  const looked = page.waitForResponse(/news=1$/);
  await page.getByRole("button", { name: /^Follow(ing| story)?: / }).click();
  await looked;
  // What had happened before the follow is in the list, but isn't new.
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  more = true;
  await page.goto("/");
  await expect(dot).toBeVisible();
  // Elsewhere the tab says so.
  const tab = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Discover with new notifications" });
  await expect(tab).toHaveCount(0);
  await page.goto("/house");
  await tab.click();
  await dot.click();
  const updates = page.getByRole("region", { name: "Updates" }).getByRole("listitem");
  await expect(updates).toHaveCount(2);
  await expect(updates.first()).toContainText("New");
  await expect(updates.nth(1)).not.toContainText("New");
  await updates.first().getByRole("link").click();
  await expect(page).toHaveURL(/story\/1$/);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  await expect(dot).toHaveCount(0);
});
