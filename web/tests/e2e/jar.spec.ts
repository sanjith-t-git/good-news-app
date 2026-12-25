import { expect, test, type Page } from "@playwright/test";

type Saved = { id: string; text: string; day: string; picture: string; look: number };
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("goody.moments") ?? "[]") as Saved[]);
const letter = (page: Page) => page.getByRole("dialog", { name: "A good moment" });
const letters = (page: Page) => page.locator("[data-letter]");

const withMoments = (page: Page, count: number) =>
  page.addInitScript((n) => {
    if (localStorage.getItem("goody.moments")) return;
    const pictures = ["cocoa", "teddy", "bread", "bicycle"];
    const list = Array.from({ length: n }, (_, i) => ({
      id: `m${i}`, text: `Good thing number ${i}`, more: i % 2 ? "" : "It was sunny.", picture: pictures[i % 4], look: i, at: 1000 - i,
      day: new Date(Date.UTC(2026, 10, 28) - i * 86_400_000).toISOString().slice(0, 10),
    }));
    localStorage.setItem("goody.moments", JSON.stringify(list));
  }, count);

/** Where each letter's middle is, once they lie still. */
const places = async (page: Page) => {
  await page.locator(".jar").evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished))); // set down on the table
  return letters(page).evaluateAll((all) =>
    all.map((e) => {
      const b = e.getBoundingClientRect();
      return { id: (e as HTMLElement).dataset.letter!, x: b.left + b.width / 2, y: b.top + b.height / 2 };
    }),
  );
};
const errors = (page: Page) => {
  const all: string[] = [];
  page.on("pageerror", (e) => all.push(e.message));
  page.on("console", (m) => m.type() === "error" && all.push(m.text()));
  return all;
};

test("from the treehouse to an empty jar, and the first letter in it", async ({ page }) => {
  const wrong = errors(page);
  const sent: string[] = [];
  page.on("request", (r) => sent.push(`${r.url()} ${r.postData() ?? ""}`));
  await page.goto("/house");
  await page.getByRole("link", { name: "Your jar of good moments" }).click();
  await expect(page).toHaveURL(/\/house\/jar$/);
  await expect(page.getByRole("heading", { level: 1, name: "Your jar" })).toBeVisible();
  await expect(page.getByText("Nothing in it yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Surprise me" })).toHaveCount(0);

  await page.getByRole("button", { name: "Add a letter" }).click();
  const sheet = page.getByRole("dialog", { name: "Something good" });
  const drop = sheet.getByRole("button", { name: "Drop it in the jar" });
  await expect(drop).toBeDisabled();
  await sheet.getByLabel("What good thing happened?").fill("Zebra pancakes with Ana");
  await sheet.getByLabel("A little more").fill("She laughed all morning.");
  await sheet.getByRole("button", { name: "Yesterday" }).click();
  await sheet.getByRole("button", { name: "Bread" }).click();
  await drop.click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("1 good moment", { exact: true })).toBeVisible();
  await expect(letters(page)).toHaveCount(1);
  await expect(letters(page)).toBeVisible();
  expect(await saved(page)).toMatchObject([{ text: "Zebra pancakes with Ana", picture: "bread", look: 0 }]);

  // What was written never leaves the device.
  await page.waitForTimeout(1200);
  expect(sent.filter((s) => /zebra/i.test(decodeURIComponent(s)))).toEqual([]);

  // One step back is the tree, and the House tab leads out of the jar too.
  await page.getByRole("link", { name: "Back to the tree" }).click();
  await expect(page).toHaveURL(/\/house$/);
  await page.goForward();
  await expect(letters(page)).toBeVisible();
  const tab = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "House" });
  await expect(tab).toHaveAttribute("aria-current", "page");
  await tab.click();
  await expect(page).toHaveURL(/\/house$/);
  expect(wrong).toEqual([]);
});

test("a tapped letter opens and goes back in", async ({ page }) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { moves: number };
    seen.moves = 0;
    const { animate } = Element.prototype;
    Element.prototype.animate = function (...how) {
      if (this.closest("dialog.letter")) seen.moves++;
      return animate.apply(this, how);
    };
  });
  const moves = () => page.evaluate(() => (window as unknown as { moves: number }).moves);
  await withMoments(page, 12);
  await page.goto("/house/jar");
  await expect(letters(page)).toHaveCount(12);
  await expect(letters(page).first()).toBeVisible();
  for (const pick of [0, 6, 8]) {
    const place = (await places(page))[pick];
    const before = await moves();
    const number = place.id.slice(1);
    await page.touchscreen.tap(place.x, place.y);
    await expect(letter(page)).toBeVisible();
    await expect(letter(page).getByText(`Good thing number ${number}`, { exact: true })).toBeVisible();
    await expect(page.locator(`[data-letter="${place.id}"]`)).toBeHidden();
    // It moves, and doesn't jump there.
    expect((await moves()) - before).toBeGreaterThan(5);
    await page.waitForTimeout(2300);
    await letter(page).getByRole("button", { name: "Put it back" }).click();
    await expect(letter(page)).toBeHidden({ timeout: 8000 });
    await expect(page.locator(`[data-letter="${place.id}"]`)).toBeVisible();
    await page.waitForTimeout(1200);
  }
});

test("a letter can be dragged around, and falls when it is let go", async ({ page }) => {
  await withMoments(page, 12);
  await page.goto("/house/jar");
  await expect(letters(page).first()).toBeVisible();
  const jar = (await page.locator(".jar").boundingBox())!;
  const high = { x: jar.x + jar.width / 2, y: jar.y + jar.height * 0.36 };
  const { id, x, y } = (await places(page))[2];
  const place = async () => (await places(page)).find((l) => l.id === id)!;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(high.x, high.y, { steps: 15 });
  await expect.poll(async () => Math.hypot((await place()).x - high.x, (await place()).y - high.y)).toBeLessThan(3);
  // Past the glass it waits at the edge.
  await page.mouse.move(jar.x + jar.width + 60, high.y, { steps: 8 });
  await page.waitForTimeout(300);
  expect((await place()).x).toBeLessThan(jar.x + jar.width - 20);
  expect((await place()).x).toBeGreaterThan(high.x + 40);
  await page.mouse.up();
  await expect.poll(async () => (await place()).y).toBeGreaterThan(high.y + 30);
  await expect(letter(page)).toHaveCount(0);
  // And it can still be opened.
  await page.waitForTimeout(1200);
  const now = await place();
  await page.mouse.click(now.x, now.y, { delay: 40 });
  await expect(letter(page).getByText(`Good thing number ${id.slice(1)}`, { exact: true })).toBeVisible();
});

test("a finger drags a letter without moving the page", async ({ page }) => {
  await withMoments(page, 8);
  await page.goto("/house/jar");
  await expect(letters(page).first()).toBeVisible();
  const { id, x, y } = (await places(page))[1];
  const place = async () => (await places(page)).find((l) => l.id === id)!;
  const phone = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...points: { x: number; y: number; id?: number }[]) =>
    phone.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  await touch("touchStart", { x, y });
  for (let i = 1; i <= 12; i++) await touch("touchMove", { x, y: y - i * 9 });
  await expect.poll(async () => Math.abs((await place()).y - (y - 108))).toBeLessThan(3);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await touch("touchEnd");
  await expect.poll(async () => (await place()).y).toBeGreaterThan(y - 60);
  await expect(letter(page)).toHaveCount(0);
});

test("a hand that sweeps through an empty spot moves the letters and opens none", async ({ page }) => {
  await withMoments(page, 12);
  await page.goto("/house/jar");
  await expect(letters(page).first()).toBeVisible();
  const jar = (await page.locator(".jar").boundingBox())!;
  const before = await places(page);
  await page.mouse.move(jar.x + jar.width / 2, jar.y + jar.height * 0.35);
  await page.mouse.down();
  await page.mouse.move(before[0].x, before[0].y, { steps: 12 });
  await page.mouse.move(before[0].x + 60, before[0].y - 10, { steps: 12 });
  await page.mouse.up();
  const after = await places(page);
  expect(after.some((l, i) => Math.hypot(l.x - before[i].x, l.y - before[i].y) > 3)).toBe(true);
  await expect(letter(page)).toHaveCount(0);
});

test("the envelope moves as one animation, so Safari shows all of it", async ({ page }) => {
  await withMoments(page, 1);
  await page.goto("/house/jar");
  const moves = () =>
    page.evaluate(() => Math.max(...[...document.querySelectorAll('[data-part="envelope"]')].map((e) => e.getAnimations().length)));
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect.poll(moves).toBe(1);
  await letter(page).getByRole("button", { name: "Put it back" }).click();
  expect(await moves()).toBe(1);
});

test("the page never shows under its envelope, on the way out or back in", async ({ page }) => {
  await withMoments(page, 1);
  await page.goto("/house/jar");
  await expect(letters(page).first()).toBeVisible();
  const click = (name: string) => page.evaluate((n) => [...document.querySelectorAll("button")].find((b) => b.textContent === n)!.click(), name);
  const under = async (ms: number) => {
    // The lid behind the letter may still be swinging, and would be in one picture and not in the other.
    await page.evaluate(() => {
      for (const a of document.getAnimations()) {
        const on = (a.effect as KeyframeEffect | null)?.target;
        if (!on?.closest("dialog, [role=dialog]") && a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
      }
    });
    await letter(page).evaluate((e, at) => {
      for (const a of e.getAnimations({ subtree: true })) {
        a.pause();
        a.currentTime = at;
      }
    }, ms);
    const envelope = (await page.locator('[data-part="envelope"]').last().boundingBox())!;
    const clip = { x: 0, y: Math.ceil(envelope.y + envelope.height) + 1, width: 400, height: 30 };
    const pages = page.locator(".letter-page");
    const shown = await page.screenshot({ clip });
    await pages.evaluate((e) => (e.style.visibility = "hidden"));
    const hidden = await page.screenshot({ clip });
    await pages.evaluate((e) => (e.style.visibility = ""));
    // The browser can draw the same shadow a shade or two lighter the second time, which nobody can see.
    const apart = await page.evaluate(
      async (both) => {
        const [a, b] = await Promise.all(
          both.map(async (bytes) => {
            const picture = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" }));
            const canvas = new OffscreenCanvas(picture.width, picture.height).getContext("2d")!;
            canvas.drawImage(picture, 0, 0);
            return canvas.getImageData(0, 0, picture.width, picture.height).data;
          }),
        );
        return a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);
      },
      [[...shown], [...hidden]],
    );
    return apart <= 4 ? "clean" : `the page shows after ${ms} ms`;
  };
  // The clock stands still, or the letter would close while it is being looked at.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await click("Surprise me");
  await expect(letter(page)).toBeVisible();
  for (const ms of [900, 1300, 1400, 1440, 1465]) expect(await under(ms)).toBe("clean");
  await letter(page).evaluate((e) => e.getAnimations({ subtree: true }).forEach((a) => a.finish()));
  await click("Put it back");
  for (const ms of [410, 430, 445, 460, 500, 600, 800]) expect(await under(ms)).toBe("clean");
});

test("a mouse that crosses the pile still opens the letter it was aimed at", async ({ page }) => {
  await withMoments(page, 5);
  for (const pick of [0, 2, 4]) {
    await page.goto("/house/jar");
    await expect(letters(page).first()).toBeVisible();
    const { id, x, y } = (await places(page))[pick];
    await page.mouse.move(20, y - 60);
    for (let i = 1; i <= 20; i++) {
      const part = 1 - (1 - i / 20) ** 3; // slower towards the end, like a hand
      await page.mouse.move(20 + (x - 20) * part, y - 60 + 60 * part);
      await page.waitForTimeout(14);
    }
    await page.waitForTimeout(100);
    await page.mouse.click(x, y, { delay: 60 });
    await expect(letter(page).getByText(`Good thing number ${id.slice(1)}`, { exact: true })).toBeVisible();
  }
});

test("the jar by the tree sounds like glass", async ({ page }) => {
  await page.addInitScript(() => {
    const heard = window as unknown as { pitches: number[] };
    heard.pitches = [];
    const { setValueAtTime } = AudioParam.prototype;
    AudioParam.prototype.setValueAtTime = function (value, at) {
      heard.pitches.push(value);
      return setValueAtTime.call(this, value, at);
    };
  });
  await page.goto("/house");
  await page.getByRole("link", { name: "Your jar of good moments" }).click();
  await expect(page).toHaveURL(/\/house\/jar$/);
  const pitches = () => page.evaluate(() => (window as unknown as { pitches: number[] }).pitches);
  await expect.poll(pitches).toEqual(expect.arrayContaining([622, 740])); // two taps on the glass
  expect(await pitches()).not.toContain(620); // and not the usual tick
});

test("the lid opens and closes", async ({ page }) => {
  await withMoments(page, 3);
  await page.goto("/house/jar");
  const turned = () =>
    page.locator(".jar-lid").evaluate((e) => {
      const m = new DOMMatrix(getComputedStyle(e).transform);
      return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
    });
  await page.getByRole("button", { name: "Open the jar" }).click();
  await expect.poll(turned).toBe(68);
  await page.getByRole("button", { name: "Close the jar" }).click();
  await expect.poll(turned).toBe(0);
});

test("a moment can be changed, and removed only after asking", async ({ page }) => {
  await withMoments(page, 2);
  await page.goto("/house/jar");
  const first = letters(page).first();
  await expect(first).toBeVisible();
  await first.focus();
  await page.keyboard.press("Enter");
  await letter(page).getByRole("button", { name: "Change" }).click();
  const sheet = page.getByRole("dialog", { name: "Change it" });
  await expect(sheet.getByRole("button", { name: "Another day" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByLabel("What good thing happened?").fill("Better words");
  await sheet.getByRole("button", { name: "Save the change" }).click();
  await expect(sheet).toBeHidden();
  await expect(letter(page).getByText("Better words")).toBeVisible();

  // A double tap only asks, and leaving it at that keeps the letter.
  const remove = letter(page).getByRole("button", { name: "Remove", exact: true });
  const yes = letter(page).getByRole("button", { name: "Yes, remove it" });
  await remove.dblclick();
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(yes).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(yes).toHaveCount(0);
  await expect(letter(page).getByText("Better words")).toBeVisible();
  expect(await saved(page)).toHaveLength(2);
  await remove.click();
  await yes.click();
  await expect(letter(page)).toHaveCount(0);
  await expect(page.getByText("1 good moment", { exact: true })).toBeVisible();
  expect(await saved(page)).toHaveLength(1);
  // Nothing is left in the way.
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect(letter(page)).toBeVisible();
});

test("the buttons under a letter fit on a small phone, and one that can't be removed stays", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await withMoments(page, 1);
  await page.goto("/house/jar");
  await page.getByRole("button", { name: "Surprise me" }).click();
  const fits = () =>
    letter(page)
      .locator(".letter-foot button")
      .evaluateAll((all) => all.every((b) => b.scrollWidth <= b.clientWidth && b.getBoundingClientRect().right <= innerWidth && b.getBoundingClientRect().top === all[0].getBoundingClientRect().top));
  await expect(letter(page).getByRole("button", { name: "Put it back" })).toBeVisible();
  expect(await fits()).toBe(true);
  await letter(page).getByRole("button", { name: "Remove", exact: true }).click();
  expect(await fits()).toBe(true);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("full");
    };
  });
  await letter(page).getByRole("button", { name: "Yes, remove it" }).click();
  await expect(letter(page).getByRole("alert")).toContainText("still in your jar");
  await expect(letter(page).getByText("Good thing number 0", { exact: false })).toBeVisible();
  expect(await saved(page)).toHaveLength(1);
});

test("a full jar shows some, and a list has them all", async ({ page }) => {
  await withMoments(page, 60);
  await page.goto("/house/jar");
  await expect(page.getByText("60 good moments")).toBeVisible();
  await expect(letters(page)).toHaveCount(27);
  await page.getByRole("button", { name: "See all" }).click();
  await page.getByRole("dialog", { name: "All your good moments" }).getByRole("button", { name: /Good thing number 59/ }).click();
  await expect(letter(page).getByText("Good thing number 59", { exact: true })).toBeVisible();
});

test("without movement the letter is simply there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withMoments(page, 5);
  await page.goto("/house/jar");
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect(letter(page).getByRole("article")).toBeVisible();
  await letter(page).getByRole("button", { name: "Put it back" }).click();
  await expect(letter(page)).toHaveCount(0);
  await expect(letters(page)).toHaveCount(5);
  for (const l of await letters(page).all()) await expect(l).toBeVisible();
});

test("everything fits on small and large screens", async ({ page }) => {
  await withMoments(page, 60);
  for (const [width, height] of [[320, 568], [375, 667], [430, 932], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/house/jar");
    await expect(letters(page).first()).toBeVisible();
    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
    const [bar, lid, jar, buttons] = [await box(".house-bar"), await box(".jar-lid"), await box(".jar"), await box(".jar-buttons")];
    expect(lid.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(jar.y + jar.height).toBeLessThanOrEqual(buttons.y + 1);
    for (const b of await page.locator(".jar-button, .house-bar > *").all()) {
      const { x, width: wide } = (await b.boundingBox())!;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + wide).toBeLessThanOrEqual(width);
    }
    await page.getByRole("button", { name: "Surprise me" }).click();
    await page.waitForTimeout(2300);
    const [sheet, back] = [await box(".letter-page"), (await letter(page).getByRole("button", { name: "Put it back" }).boundingBox())!];
    expect(sheet.y).toBeGreaterThanOrEqual(0);
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(back.y);
    expect(back.y + back.height).toBeLessThanOrEqual(height);
  }
});

test("letters, their opening and the lid each have a sound, and none with sounds off", async ({ page }) => {
  await page.addInitScript(() => {
    const count = window as unknown as { paper: number; notes: number };
    count.paper = count.notes = 0;
    const { createBufferSource, createOscillator } = BaseAudioContext.prototype;
    BaseAudioContext.prototype.createBufferSource = function () {
      count.paper++;
      return createBufferSource.call(this);
    };
    BaseAudioContext.prototype.createOscillator = function () {
      count.notes++;
      return createOscillator.call(this);
    };
  });
  const made = () => page.evaluate(() => [(window as unknown as { paper: number }).paper, (window as unknown as { notes: number }).notes]);
  await withMoments(page, 12);
  await page.goto("/house/jar");
  await expect(letters(page).first()).toBeVisible();
  await page.getByRole("button", { name: "Open the jar" }).click();
  // Wood, air and four bells. Letters that jump against the glass can add to it.
  await expect.poll(async () => (await made())[1]).toBeGreaterThanOrEqual(6);
  expect((await made())[0]).toBe(0);
  await page.waitForTimeout(1500);

  const { x, y } = (await places(page))[0];
  await page.mouse.move(x - 50, y);
  await page.mouse.move(x + 50, y, { steps: 20 });
  await expect.poll(async () => (await made())[0]).toBeGreaterThan(0);
  await page.mouse.move(5, 300);
  await page.waitForTimeout(1500);
  const [rustled] = await made();
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect.poll(async () => (await made())[0]).toBe(rustled + 4);

  await page.evaluate(() => localStorage.setItem("goody.settings", JSON.stringify({ sounds: false })));
  await page.reload();
  await expect(letters(page).first()).toBeVisible();
  await page.getByRole("button", { name: "Open the jar" }).click();
  await page.mouse.move(x - 50, y);
  await page.mouse.move(x + 50, y, { steps: 20 });
  await page.getByRole("button", { name: "Surprise me" }).click();
  await page.waitForTimeout(700);
  expect(await made()).toEqual([0, 0]);
});
