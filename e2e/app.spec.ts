// The main journeys of SVGSmith, in the built site and with the real optimiser.
import { readFileSync } from "node:fs";
import { type Download, expect, type Page, test } from "@playwright/test";
import { unzipSync } from "fflate";
import { overflow, settle, shoot, sizes, watch } from "./site";

const bytes = (text: string) => Buffer.byteLength(text);
const contentOf = async (download: Download) => readFileSync(await download.path());

test.describe("the rhinoceros on the home page", () => {
  const code = (page: Page) => page.locator(".hero-code").innerText();
  const weight = async (page: Page) => Number((await page.locator(".hero-weight strong").innerText()).replace(/\D/g, ""));
  /** Where the points are on the screen, read from the overlay itself. */
  const points = (page: Page) =>
    page.locator(".stage").evaluate((stage) => {
      const { left, top, width } = stage.getBoundingClientRect();
      const d = stage.querySelector(".marks-point:not(.under)")?.getAttribute("d") ?? "";
      return [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: left + (Number(x) * width) / 48, y: top + (Number(y) * width) / 48 }));
    });

  test("gets lighter and coarser as decimals are taken away", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/");
    await settle(page);
    expect(await weight(page)).toBe(bytes(await code(page)));
    const start = await weight(page);
    // All stops have been compared once the marks of the coarse ones are there.
    await expect(page.locator(".ruler-stops [data-changed]").first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".hero-changed")).toContainText(/\d/);
    await settle(page, 1500);
    await shoot(page, "hero-rest");
    const slider = page.getByRole("slider", { name: "Decimals" });
    await slider.focus();
    await page.keyboard.press("Home");
    await expect(page.locator(".hero-code i")).toHaveCount(0);
    expect(await weight(page)).toBeLessThan(start * 0.6);
    expect(await weight(page)).toBe(bytes(await code(page)));
    // Without decimals every number in the paths is a whole one.
    expect(await code(page)).not.toMatch(/ d="[^"]*\.\d/);
    await expect.poll(async () => Number((await page.locator(".hero-changed").innerText()).replace(/\D/g, ""))).toBeGreaterThan(5000);
    await settle(page, 600);
    await shoot(page, "hero-coarse");
    await page.getByLabel("Decimals", { exact: true }).first().fill("6");
    await expect(slider).toHaveValue("6");
    expect(await weight(page)).toBeGreaterThan(start * 1.5);
    await settle(page, 600);
    await shoot(page, "hero-fine");
    expect(problems).toEqual([]);
  });

  test("changes its code when a point is dragged, and takes the change into the tool", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/");
    await settle(page, 600);
    const before = await code(page);
    const all = await points(page);
    // The tip of the horn is the highest point on the right.
    const tip = all.filter(({ x }) => x > (all.reduce((sum, one) => sum + one.x, 0) / all.length) * 1.4).sort((a, b) => a.y - b.y)[0];
    await page.mouse.move(tip.x, tip.y);
    await expect(page.locator(".ring.hover")).toBeVisible();
    await page.mouse.down();
    await page.mouse.move(tip.x + 20, tip.y - 40, { steps: 6 });
    await page.mouse.move(tip.x + 30, tip.y - 70, { steps: 6 });
    await expect.poll(() => code(page), { timeout: 20_000 }).not.toBe(before);
    await shoot(page, "hero-drag");
    await page.mouse.up();
    await expect(page.locator(".hero-code mark")).toBeVisible();
    await settle(page, 700);
    await shoot(page, "hero-dragged");
    expect(await weight(page)).toBe(bytes(await code(page)));
    await page.getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => code(page)).toBe(before);
    expect(problems).toEqual([]);
  });

  test("can be reshaped with the keyboard alone", async ({ page }) => {
    await page.goto("/");
    await settle(page, 500);
    const before = await code(page);
    await page.getByRole("application", { name: "The drawing with its points" }).focus();
    await page.keyboard.press("PageDown");
    await page.keyboard.press("PageDown");
    await expect(page.locator(".ring")).toBeVisible();
    for (let i = 0; i < 4; i += 1) await page.keyboard.press("Shift+ArrowRight");
    await expect.poll(() => code(page), { timeout: 20_000 }).not.toBe(before);
    const moved = await code(page);
    await page.keyboard.press("Delete");
    await expect.poll(() => code(page)).not.toBe(moved);
    await page.keyboard.press("Escape");
    await expect(page.locator(".ring")).toHaveCount(0);
    await page.getByRole("button", { name: "Reset to original" }).click();
    await expect.poll(() => code(page)).toBe(before);
  });
});

test("the smithy icons fall into line and leave as one sprite", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await expect(page.locator(".set-note span")).toHaveCount(5);
  await page.locator(".set").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Make them match" }).click();
  await expect(page.locator(".set-note span")).toHaveCount(0);
  await settle(page, 400);
  await shoot(page, "set-matched");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save the sprite" }).click()]);
  const sprite = (await contentOf(download)).toString();
  expect(sprite.match(/<symbol /g)).toHaveLength(12);
  await expect(page.locator(".set-sprite p")).toContainText(new Intl.NumberFormat("en").format(bytes(sprite)));
});

test("one drawing leaves as five files", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const section = page.locator(".outputs");
  await section.getByRole("radio", { name: "hammer" }).check();
  await expect(section.getByRole("heading", { name: "hammer.svg" })).toBeVisible();
  await expect(section.locator("pre").nth(1)).toContainText("Hammer");
  const press = async (name: string) => contentOf((await Promise.all([page.waitForEvent("download"), section.getByRole("button", { name }).click()]))[0]);
  expect((await press("Download SVG")).toString()).toContain("<svg");
  const png = await press("Download PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([512, 512]);
  const files = Object.keys(unzipSync(await press("Download favicon set")));
  expect(files).toEqual(expect.arrayContaining(["icon.svg", "favicon-32x32.png", "apple-touch-icon.png", "README.txt"]));
});

test("the home page fits a phone in every width", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await settle(page, 500);
  expect(await overflow(page)).toEqual([]);
  await page.setViewportSize(sizes.phone);
  await settle(page, 1500);
  await shoot(page, "hero-phone");
});
