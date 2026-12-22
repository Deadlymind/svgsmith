// The main journeys of SVGSmith, in the built site and with the real optimiser.
import { readFileSync } from "node:fs";
import { type Download, expect, type Page, test } from "@playwright/test";
import { unzipSync } from "fflate";
import { overflow, report, settle, shoot, sizes, watch } from "./site";

const bytes = (text: string) => Buffer.byteLength(text);
const contentOf = async (download: Download) => readFileSync(await download.path());
/** How many pixels of two pictures differ in a way one can see. */
const unlike = (page: Page, one: Buffer, two: Buffer) =>
  page.evaluate(
    async (pictures) => {
      const [left, right] = await Promise.all(
        pictures.map(async (data) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d") as OffscreenCanvasRenderingContext2D;
          context.drawImage(bitmap, 0, 0);
          return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
        }),
      );
      let count = 0;
      for (let at = 0; at < left.length; at += 4) if ([0, 1, 2].some((channel) => Math.abs(left[at + channel] - right[at + channel]) > 64)) count += 1;
      return count;
    },
    [one.toString("base64"), two.toString("base64")],
  );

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
    await expect(page.locator(".ruler-stops [data-changed]")).not.toHaveCount(0, { timeout: 15_000 });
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
    // The tool goes on with the drawing as it stands here, and with the same number of decimals.
    await page.getByLabel("Decimals", { exact: true }).first().fill("1");
    await expect.poll(() => code(page)).not.toBe(before);
    const rounded = await code(page);
    await page.getByRole("application", { name: "The drawing with its points" }).focus();
    await page.keyboard.press("PageDown");
    await page.keyboard.press("Shift+ArrowUp");
    await expect.poll(() => code(page), { timeout: 20_000 }).not.toBe(rounded);
    const mine = await code(page);
    await page.getByRole("button", { name: "Edit the rhinoceros" }).click();
    await expect(page).toHaveURL(/\/optimize\/$/);
    await expect.poll(() => tool.code(page), { timeout: 20_000 }).toBe(mine);
    await expect(page.getByRole("slider", { name: "Decimals" })).toHaveValue("1");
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
  await section.evaluate((element) => element.scrollIntoView());
  await settle(page, 400);
  await shoot(page, "home-outputs");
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

const plainWeight = (text: string) => Number(text.replace(/\D/g, ""));
const tool = {
  open: async (page: Page, query = "") => {
    await page.goto(`/optimize/${query}`);
    await settle(page, 500);
  },
  weight: async (page: Page) => plainWeight(await page.locator(".weight strong").innerText()),
  code: (page: Page) => page.getByRole("region", { name: /^Optimised markup of/ }).innerText(),
  drawer: (page: Page, name: string) => page.locator(".rail").getByRole("button", { name, exact: true }).click(),
  give: (page: Page, files: Record<string, string>) =>
    page.locator('input[type="file"]').setInputFiles(Object.entries(files).map(([name, text]) => ({ name, mimeType: "image/svg+xml", buffer: Buffer.from(text) }))),
  save: async (page: Page, name: string | RegExp) => (await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name, exact: typeof name === "string" }).first().click()]))[0],
  points: (page: Page) =>
    page.locator(".canvas svg.marks").last().evaluate((svg) => {
      const { left, top, width, height } = svg.getBoundingClientRect();
      const [x0, y0, w, h] = (svg.getAttribute("viewBox") ?? "0 0 1 1").split(" ").map(Number);
      const d = svg.querySelector(".marks-point:not(.under)")?.getAttribute("d") ?? "";
      return [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: left + ((Number(x) - x0) * width) / w, y: top + ((Number(y) - y0) * height) / h }));
    }),
};
const square = (colour: string, size = 24) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><!-- made by hand --><rect x="4.00001" y="4" width="${size - 8}" height="${size - 8}" fill="${colour}"/></svg>`;

test.describe("the workspace", () => {
  test("opens with a drawing, says what it weighs and saves exactly what it shows", async ({ page }) => {
    const problems = watch(page);
    const elsewhere: string[] = [];
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) elsewhere.push(request.url());
    });
    await tool.open(page);
    await expect(page.locator(".verdict")).toContainText("Pixel check", { timeout: 15_000 });
    await shoot(page, "tool-first");
    const code = await tool.code(page);
    expect(await tool.weight(page)).toBe(bytes(code));
    const download = await tool.save(page, "Download SVG");
    expect(download.suggestedFilename()).toBe("rhinoceros.min.svg");
    expect((await contentOf(download)).toString()).toBe(code);

    // The ruler takes digits away, and every stop says beforehand what the file will weigh there.
    const slider = page.getByRole("slider", { name: "Decimals" });
    await slider.focus();
    await page.keyboard.press("Home");
    await expect.poll(() => tool.code(page)).not.toMatch(/ d="[^"]*\.\d/);
    expect(await tool.weight(page)).toBe(plainWeight(await page.locator(".ruler-stops [data-now] small").innerText()));
    await expect(page.locator(".verdict")).toHaveAttribute("data-verdict", "different", { timeout: 15_000 });
    await expect(page.locator(".ruler-stops small")).toHaveCount(9);
    await page.locator(".verdict").click();
    await settle(page, 700);
    await shoot(page, "tool-difference");
    expect(problems).toEqual([]);
    expect(elsewhere.filter((url) => new URL(url).origin !== new URL(page.url()).origin)).toEqual([]);
  });

  test("takes a dragged point back and forth, and finds the work again after a reload", async ({ page }) => {
    await tool.open(page);
    const before = await tool.code(page);
    const all = await tool.points(page);
    expect(all.length).toBeGreaterThan(60);
    const top = [...all].sort((a, b) => a.y - b.y)[0];
    await page.mouse.move(top.x, top.y);
    await expect(page.locator(".ring.hover")).toBeVisible();
    await page.mouse.down();
    await page.mouse.move(top.x + 20, top.y + 40, { steps: 5 });
    await page.mouse.move(top.x + 30, top.y + 90, { steps: 5 });
    await expect.poll(() => tool.code(page), { timeout: 20_000 }).not.toBe(before);
    await page.mouse.up();
    await expect(page.getByRole("group", { name: "Point" })).toBeVisible();
    await settle(page, 900);
    await shoot(page, "tool-dragged");
    const after = await tool.code(page);
    expect(await tool.weight(page)).toBe(bytes(after));
    await page.keyboard.press("Control+z");
    await expect.poll(() => tool.code(page)).toBe(before);
    await page.keyboard.press("Control+Shift+z");
    await expect.poll(() => tool.code(page)).toBe(after);
    await page.waitForTimeout(1200);
    await page.reload();
    await settle(page, 500);
    await expect.poll(() => tool.code(page)).toBe(after);
  });

  /** The drawer with the files says when the last change has arrived in the storage. */
  const kept = (page: Page) => expect(page.locator(".drawer")).toContainText("Your files are kept in this browser until you remove them.");

  test("a reload does not bring back what was undone", async ({ page }) => {
    await tool.open(page);
    const first = await tool.code(page);
    await tool.drawer(page, "Files");
    const top = (await tool.points(page)).sort((a, b) => a.y - b.y)[0];
    await page.mouse.click(top.x, top.y);
    await expect(page.getByRole("group", { name: "Point" })).toBeVisible();
    await page.keyboard.press("Shift+ArrowUp");
    await expect.poll(() => tool.code(page)).not.toBe(first);
    await kept(page);
    await page.keyboard.press("Control+z");
    await expect.poll(() => tool.code(page)).toBe(first);
    await page.waitForTimeout(1200);
    await page.reload();
    await settle(page, 700);
    expect(await tool.code(page)).toBe(first);
  });

  test("a new name is kept, also when the page closes right after the last letter", async ({ page }) => {
    await tool.open(page);
    const name = page.getByRole("textbox", { name: "Name of the file" });
    await name.fill("pachyderm.svg");
    await page.reload();
    await settle(page, 700);
    await expect(name).toHaveValue("pachyderm.svg");
  });

  test("files removed by Redo are gone from the browser, too", async ({ page }) => {
    await tool.open(page);
    await tool.give(page, { "one.svg": square("#0000ff"), "two.svg": square("#00aa00") });
    await tool.drawer(page, "Files");
    await page.getByRole("button", { name: "Remove all" }).click();
    await expect(page.locator(".strip-name")).toHaveText("Nothing open");
    await page.keyboard.press("Control+z");
    await expect(page.locator(".files .file-picture")).toHaveCount(3);
    await kept(page);
    await page.keyboard.press("Control+Shift+z");
    await expect(page.locator(".strip-name")).toHaveText("Nothing open");
    await page.waitForTimeout(1200);
    await page.goto("/privacy/");
    await expect(page.locator(".kept")).toContainText("No files at the moment");
  });

  test("a preset ticked before the page is awake counts for the work of the last visit", async ({ page }) => {
    await tool.open(page);
    await tool.give(page, { "kept.svg": square("#0000ff") });
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("kept.svg");
    const aggressive = page.getByRole("radio", { name: "Aggressive" });
    await expect(aggressive).not.toBeChecked();
    await page.waitForTimeout(1200);
    let wake = () => {};
    const awake = new Promise<void>((done) => {
      wake = done;
    });
    await page.route(/\.js(\?|$)/, async (route) => {
      await awake;
      await route.continue();
    });
    await page.goto("/optimize/", { waitUntil: "commit" });
    await aggressive.check();
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("rhinoceros.svg");
    wake();
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("kept.svg", { timeout: 15_000 });
    await page.waitForTimeout(500);
    await expect(aggressive).toBeChecked();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("shows where the markup is broken and takes typing back", async ({ page }) => {
    await tool.open(page);
    await tool.give(page, { "square.svg": square("#ff0000") });
    await page.getByRole("radio", { name: "Source" }).check();
    const field = page.getByRole("textbox", { name: "Source of square.svg" });
    await expect(field).toHaveValue(square("#ff0000"));
    await field.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("\n<oops", { delay: 20 });
    const alert = page.locator(".notice[role=alert]");
    await expect(alert).toContainText("The markup has an error");
    await settle(page, 400);
    await shoot(page, "tool-error");
    await page.getByRole("button", { name: "Go to line 2" }).click();
    await expect(field).toBeFocused();
    // Saving explains itself instead of doing nothing.
    await page.getByRole("button", { name: "Download SVG" }).click();
    await expect(page.locator(".k-toasts")).toContainText("Fix the markup in the code view first");
    await field.focus();
    await page.keyboard.press("Control+z");
    await expect(field).toHaveValue(square("#ff0000"));
    await expect(alert).toHaveCount(0);
    await field.fill(square("#00ff00"));
    await page.getByRole("radio", { name: "Result" }).check();
    await expect.poll(() => tool.code(page)).toMatch(/#0f0/);
  });

  test("edits colours, viewBox, lines and names, each with a way back", async ({ page }) => {
    await tool.open(page);
    const source = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#123456" stroke-width="2"><path d="M6 6h12v12H6z"/></svg>';
    await tool.give(page, { "frame.svg": source });
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("frame.svg");
    await tool.drawer(page, "Edit");
    const drawer = page.locator(".drawer");
    await drawer.getByRole("textbox", { name: "Replace #123456 with" }).fill("teal");
    await page.keyboard.press("Enter");
    await expect.poll(() => tool.code(page)).toContain("teal");
    await drawer.getByRole("button", { name: "Crop to content" }).click();
    await expect.poll(() => tool.code(page)).toContain('viewBox="5 5 14 14"');
    await drawer.getByRole("button", { name: "Add", exact: true }).click();
    await expect.poll(() => tool.code(page)).toContain('viewBox="3 3 18 18"');
    await drawer.getByRole("button", { name: "Apply" }).click();
    await expect.poll(() => tool.code(page)).toContain('stroke-width="3"');
    await drawer.getByRole("textbox", { name: "Title" }).fill("A frame");
    await expect.poll(() => tool.code(page)).toContain("<title");
    await settle(page, 400);
    await shoot(page, "tool-edit");
    await drawer.getByRole("button", { name: "Reset to original" }).click();
    await expect.poll(() => tool.code(page)).toContain("#123456");
    await page.keyboard.press("Control+z");
    await expect.poll(() => tool.code(page)).toContain("teal");
  });

  test("the drawing keeps its place while points and shapes are chosen", async ({ page }) => {
    await tool.open(page);
    for (const [width, height] of [
      [1280, 720],
      [1440, 900],
      [1200, 800],
      [1024, 768],
      [800, 700],
    ]) {
      await page.setViewportSize({ width, height });
      if (width === 800) await tool.drawer(page, "Steps");
      await settle(page, 400);
      const place = () => page.locator(".canvas").boundingBox();
      const before = await place();
      const [first] = await tool.points(page);
      await page.mouse.click(first.x, first.y);
      await expect(page.getByRole("group", { name: "Point" }), `a point at ${width}`).toBeVisible();
      expect(await place(), `a point at ${width}`).toEqual(before);
      await page.keyboard.press("Escape");
      const film = (await page.locator(".film").boundingBox()) as { x: number; y: number; width: number; height: number };
      await page.mouse.click(film.x + film.width * 0.21, film.y + film.height * 0.33);
      await expect(page.getByRole("group", { name: "Chosen shape" }), `a shape at ${width}`).toBeVisible();
      expect(await place(), `a shape at ${width}`).toEqual(before);
      expect(await overflow(page), `${width}`).toEqual([]);
      if (width === 1280 || width === 800) {
        await settle(page, 300);
        await shoot(page, width === 800 ? "tablet-shape" : "tool-shape");
      }
      await page.keyboard.press("Escape");
    }
  });

  test("exports pictures, components, Android and data URIs", async ({ page }) => {
    await tool.open(page);
    await tool.drawer(page, "Export");
    const drawer = page.locator(".drawer");
    await settle(page, 300);
    // The way out is in sight before anybody scrolls.
    await expect(drawer.getByRole("button", { name: /^Download PNG/ })).toBeInViewport({ ratio: 1 });
    await shoot(page, "tool-export-image");
    await drawer.getByLabel("Width (px)").fill("640");
    const png = await contentOf(await tool.save(page, /^Download PNG/));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([640, 387]);
    // The size is still there when the drawer comes back and after the drawing has changed.
    await tool.drawer(page, "Edit");
    await tool.drawer(page, "Export");
    await page.getByRole("slider", { name: "Decimals" }).press("ArrowLeft");
    await expect.poll(() => tool.weight(page)).toBe(3445);
    await expect(drawer.getByLabel("Width (px)")).toHaveValue("640");
    const lighter = await contentOf(await tool.save(page, /^Download PNG/));
    expect([lighter.readUInt32BE(16), lighter.readUInt32BE(20)]).toEqual([640, 387]);
    await drawer.getByRole("radio", { name: "Component" }).check();
    await expect(drawer.locator("pre")).toContainText("export function Rhinoceros(props: SVGProps<SVGSVGElement>)");
    await drawer.getByRole("radio", { name: "Vue" }).check();
    await expect(drawer.locator("pre")).toContainText("<template>");
    await drawer.getByRole("radio", { name: "Svelte" }).check();
    await expect(drawer.locator("pre")).toContainText("$props()");
    await settle(page, 300);
    await shoot(page, "tool-export-component");
    await drawer.getByRole("radio", { name: "Android" }).check();
    await expect(drawer.locator("pre")).toContainText("android:pathData");
    await drawer.getByRole("radio", { name: "Data URI" }).check();
    await expect(drawer.locator("pre").first()).toContainText("data:image/svg+xml");
    await drawer.getByRole("radio", { name: "Favicons" }).check();
    const files = Object.keys(unzipSync(await contentOf(await tool.save(page, "Download favicon set"))));
    expect(files).toEqual(expect.arrayContaining(["icon.svg", "favicon-16x16.png", "apple-touch-icon.png", "icon-512.png"]));
  });

  test("switches single steps off and finds the fewest decimals", async ({ page }) => {
    await tool.open(page);
    await tool.give(page, { "square.svg": square("#ff0000") });
    await expect.poll(() => tool.code(page)).not.toContain("made by hand");
    const light = await tool.weight(page);
    const drawer = page.locator(".drawer");
    await drawer.getByRole("switch", { name: "Remove comments" }).uncheck();
    await expect.poll(() => tool.code(page)).toContain("made by hand");
    expect(await tool.weight(page)).toBeGreaterThan(light);
    await settle(page, 500);
    await shoot(page, "tool-steps");
    await drawer.getByRole("button", { name: "Find the fewest decimals" }).click();
    await expect(page.locator(".k-toasts")).toContainText("0 decimals are enough", { timeout: 20_000 });
    await expect(page.getByRole("slider", { name: "Decimals" })).toHaveValue("0");
    await drawer.getByRole("button", { name: "Reset all settings" }).click();
    await expect.poll(() => tool.weight(page)).toBe(light);
  });

  test("checks a set, brings it into line and joins it to one sprite", async ({ page }) => {
    const problems = watch(page);
    await tool.open(page);
    await tool.drawer(page, "Files");
    await page.locator(".drawer").getByRole("button", { name: /^Smithy icons/ }).click();
    await expect(page.locator(".family-check p")).toContainText("4 files stand out", { timeout: 20_000 });
    await settle(page, 800);
    await shoot(page, "tool-set");
    await page.getByRole("button", { name: "Make them match" }).click();
    await expect(page.locator(".family-check p")).toContainText("agree", { timeout: 20_000 });
    const sprite = (await contentOf(await tool.save(page, "Save the sprite"))).toString();
    expect(sprite.match(/<symbol /g)).toHaveLength(12);
    await page.getByRole("radio", { name: "In your page" }).check();
    // The line for a page is shown whole, and not cut off at the frame.
    expect.soft(await page.getByRole("region", { name: "Code for one icon" }).evaluate((box) => box.scrollWidth - box.clientWidth), "the line for a page").toBeLessThanOrEqual(0);
    await expect(page.locator(".sprite pre")).toContainText("sprite.svg#");
    await settle(page, 300);
    await shoot(page, "tool-set-use");
    const zip = unzipSync(await contentOf(await tool.save(page, "Download all as ZIP")));
    expect(Object.keys(zip).filter((name) => name.endsWith(".svg"))).toHaveLength(12);
    const summary = Object.entries(zip).find(([name]) => name.endsWith(".csv"));
    expect(Buffer.from(summary?.[1] ?? []).toString()).toContain("hammer.svg");
    // Taking all of them away can be taken back.
    await page.getByRole("button", { name: "Remove all" }).click();
    await expect(page.getByRole("heading", { name: "Nothing on the bench" })).toBeVisible();
    await settle(page, 300);
    await shoot(page, "tool-empty");
    await page.keyboard.press("Control+z");
    await expect(page.locator(".family-grid li")).toHaveCount(12);
    expect(problems).toEqual([]);
  });

  test("says what it stripped, and nothing of it ever runs", async ({ page }) => {
    const wanted: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("example.invalid")) wanted.push(request.url());
    });
    await tool.open(page);
    await tool.drawer(page, "Files");
    await page.locator(".drawer").getByRole("button", { name: /^Untrusted example/ }).click();
    await expect(page.locator(".notice")).toContainText("Stripped");
    expect(await tool.code(page)).not.toMatch(/<script|onload|onclick|example\.invalid/i);
    for (const mode of ["Slider", "Side by side", "Difference", "Points"]) await page.getByRole("radio", { name: mode }).check();
    await tool.drawer(page, "Steps");
    await page.locator(".switches").getByRole("switch", { name: "Strip scripts and external references" }).uncheck();
    await expect(page.locator(".notice")).toContainText("Script stripping is off");
    await expect.poll(() => tool.code(page)).toContain("<script");
    await page.getByRole("button", { name: "Strip them" }).click();
    await expect.poll(() => tool.code(page)).not.toContain("<script");
    expect(await page.evaluate(() => (window as { __svgsmithProbe?: string }).__svgsmithProbe)).toBeUndefined();
    expect(wanted).toEqual([]);
  });

  test("keeps an animated file moving", async ({ page }) => {
    await tool.open(page);
    await tool.drawer(page, "Files");
    await page.locator(".drawer").getByRole("button", { name: /^Hammer at work/ }).click();
    await expect(page.locator(".notice")).toContainText("This file is animated");
    await expect(page.locator(".verdict")).toContainText("looks the same", { timeout: 20_000 });
    await tool.drawer(page, "Steps");
    await page.getByRole("radio", { name: "Aggressive" }).check();
    await expect(page.locator(".drawer")).toContainText("steps are left out for this file");
    await expect.poll(() => tool.code(page)).toMatch(/opacity="0"><animate /);
    expect((await tool.code(page)).match(/<circle/g)).toHaveLength(3);
    // Points lie on the drawing at rest. The slider shows it moving.
    const picture = async (at = 0) => decodeURIComponent((await page.locator(".film img").nth(at).getAttribute("src")) ?? "");
    expect(await picture()).toContain("animation:none!important");
    expect(await picture()).not.toContain("<animate");
    await settle(page, 300);
    await shoot(page, "tool-animated");
    await page.getByRole("radio", { name: "Slider" }).check();
    expect(await picture(1)).toContain("<animate");
    expect(await picture(1)).not.toContain("animation:none!important");
  });

  test("says when a colour cannot be read, and when a part lies outside", async ({ page }) => {
    await tool.open(page);
    await tool.give(page, { "square.svg": square("#ff0000") });
    await tool.drawer(page, "Edit");
    const drawer = page.locator(".drawer");
    await drawer.getByRole("textbox", { name: "Replace #ff0000 with" }).fill("rde");
    await page.keyboard.press("Enter");
    await expect(page.locator(".k-toasts")).toContainText("“rde” is not a colour");
    await expect(drawer).not.toContainText("lies outside this window");
    await drawer.getByLabel("Width", { exact: true }).first().fill("12,5");
    await expect(drawer).toContainText("lies outside this window");
    await expect.poll(() => tool.code(page)).toContain('viewBox="0 0 12.5 24"');
  });

  test("names the files it leaves out", async ({ page }) => {
    await tool.open(page);
    await tool.give(page, { "good.svg": square("#0000ff"), "letter.svg": "Dear Sir or Madam" });
    await expect(page.locator(".k-toasts")).toContainText("letter.svg");
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("good.svg");
    // A set is made from what can be read. What cannot is named at the sprite and at the export.
    await tool.give(page, { "fine.svg": square("#00aa00"), "cut-off.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M1 1h7` });
    await expect(page.locator(".sprite")).toContainText("1 file is left out because its markup has an error: cut-off.svg", { timeout: 15_000 });
    await expect(page.locator(".family-check p")).not.toContainText("agree");
    const sprite = (await contentOf(await tool.save(page, "Save the sprite"))).toString();
    expect([...sprite.matchAll(/<symbol id="([^"]+)"/g)].map(([, id]) => id)).toEqual(["good", "fine"]);
    await tool.drawer(page, "Export");
    await expect(page.locator(".drawer")).toContainText("cut-off.svg");
    await expect(page.locator(".drawer").getByRole("button", { name: "Download 2 images" })).toBeEnabled();
    await settle(page, 300);
    await shoot(page, "tool-left-out");
  });

  test("compares before and after in three ways", async ({ page }) => {
    await tool.open(page);
    await page.getByRole("radio", { name: "Slider" }).check();
    await settle(page, 300);
    const divider = page.getByRole("slider", { name: /^Position of the divider/ });
    await divider.focus();
    await page.keyboard.press("Shift+ArrowLeft");
    await expect(divider).toHaveAttribute("aria-valuenow", "40");
    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.getByRole("button", { name: "Zoom in" }).click();
    await settle(page, 300);
    await shoot(page, "tool-slider");
    await page.getByRole("radio", { name: "Side by side" }).check();
    await settle(page, 300);
    await shoot(page, "tool-side");
    await page.getByRole("button", { name: "Fit to view" }).click();
    await expect(page.locator(".board-zoom")).toHaveText("Fitted");
  });
});

test.describe("the workspace on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true });

  test("edits a point, reads the code and saves", async ({ page }) => {
    const problems = watch(page);
    await tool.open(page);
    await shoot(page, "phone-tool");
    expect(await overflow(page)).toEqual([]);
    const before = await tool.weight(page);
    const top = [...(await tool.points(page))].sort((a, b) => a.y - b.y)[0];
    await page.touchscreen.tap(top.x, top.y);
    const group = page.getByRole("group", { name: "Point" });
    await expect(group).toBeVisible();
    await group.getByLabel("Y").fill("20");
    await page.keyboard.press("Enter");
    await settle(page, 700);
    await shoot(page, "phone-point");
    for (const name of ["Steps", "Edit", "Files", "Export", "Code"]) {
      await tool.drawer(page, name);
      await settle(page, 300);
      expect(await overflow(page), name).toEqual([]);
      await shoot(page, `phone-${name.toLowerCase()}`);
    }
    const code = await tool.code(page);
    expect(await tool.weight(page)).toBe(bytes(code));
    expect((await contentOf(await tool.save(page, "Download SVG"))).toString()).toBe(code);
    await page.locator(".strip").getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => tool.weight(page)).toBe(before);
    expect(problems).toEqual([]);
  });

  test("shows a set and its sprite", async ({ page }) => {
    await tool.open(page);
    await tool.drawer(page, "Files");
    await page.locator(".drawer").getByRole("button", { name: /^Smithy icons/ }).click();
    await tool.drawer(page, "Files");
    await expect(page.locator(".family-grid li")).toHaveCount(12);
    await expect(page.locator(".family-check p")).toContainText("stand out", { timeout: 20_000 });
    await settle(page, 500);
    await shoot(page, "phone-set");
    await tool.drawer(page, "Code");
    await settle(page, 300);
    await shoot(page, "phone-sprite");
    expect(await overflow(page)).toEqual([]);
  });
});

/** Texts that have no translation yet get as long as one may well be. Names and code stay as they are. */
const stretch = (page: Page, lang: string) =>
  page.evaluate((translated) => {
    const known = new Set(translated);
    const skip = "[translate=no]:not(html), [data-user-content], [data-kit], pre, code, textarea, script, style, svg";
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node instanceof Element && node.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const texts: Text[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node instanceof Text) texts.push(node);
    const store = window as unknown as { longer?: WeakMap<Text, string> };
    const longer = (store.longer ??= new WeakMap());
    for (const node of texts) {
      const text = node.data.trim();
      if (!/\p{L}{3}/u.test(text) || known.has(text) || longer.get(node) === node.data) continue;
      const more = `${text}${text.includes(" ") ? " " : ""}${text.slice(0, Math.ceil(text.length * 0.4))}`;
      node.data = node.data.replace(text, () => more);
      longer.set(node, node.data);
    }
  }, Object.values(JSON.parse(readFileSync(`public/locales/${lang}.json`, "utf8")) as Record<string, string>));

for (const lang of ["de", "uk", "ar"]) {
  test(`fits the narrowest phone in ${lang}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 320, height: 700 });
    const open = async (route: string) => {
      await page.goto(`${route}?lang=${lang}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
      await settle(page, 400);
    };
    const fits = async (where: string) => {
      await stretch(page, lang);
      await page.waitForTimeout(150);
      expect.soft(await overflow(page), where).toEqual([]);
    };
    for (const route of ["/", "/faq/", "/privacy/"]) {
      await open(route);
      await fits(route);
    }
    await open("/optimize/");
    await fits("the drawing");
    for (const name of ["steps", "edit", "files", "export", "code"]) {
      await page.locator(`.rail-${name}`).click();
      await settle(page, 250);
      await fits(name);
      if (name !== "code") {
        // Each drawer opens at its head, and nothing lies on top of it.
        const head = page.locator(".drawer > .panel-head");
        await expect.soft(head.getByRole("heading"), name).toBeInViewport({ ratio: 1 });
        expect.soft(await head.evaluate((row) => row.scrollHeight - row.clientHeight), `the head of ${name}`).toBeLessThan(2);
      }
      await shoot(page, `narrow-${lang}-${name}`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator(".rail-edit").click();
    await settle(page, 300);
    await fits("a wide window");
    await shoot(page, `wide-${lang}`);
  });
}

test("the workspace on a tablet", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await tool.open(page);
  await shoot(page, "tablet-tool");
  await tool.drawer(page, "Steps");
  await settle(page, 300);
  await shoot(page, "tablet-steps");
  await page.setViewportSize({ width: 768, height: 1024 });
  await settle(page, 400);
  await shoot(page, "tablet-upright");
  expect(await overflow(page)).toEqual([]);
});

test.describe("files on their way in", () => {
  test("a link opens the samples, and a reload keeps what was done with them", async ({ page }) => {
    await tool.open(page, "?sample=1");
    await expect(page.locator(".family-grid li")).toHaveCount(18, { timeout: 20_000 });
    await expect(page).toHaveURL(/\/optimize\/$/);
    await page.locator(".family-grid").getByText("anvil-badge", { exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("anvil-badge.svg");
    await page.waitForTimeout(1200);
    await page.reload();
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("anvil-badge.svg");
    await tool.drawer(page, "Files");
    await expect(page.locator(".drawer .files li")).toHaveCount(19);
  });

  test("markup can be pasted anywhere or into the dialog", async ({ page }) => {
    await tool.open(page);
    await page.evaluate((markup) => {
      const data = new DataTransfer();
      data.setData("text/plain", markup);
      document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, square("#336699"));
    await expect.poll(() => tool.code(page)).toContain("#369");
    await tool.drawer(page, "Files");
    await page.locator(".drawer").getByRole("button", { name: "Paste SVG markup" }).click();
    const dialog = page.getByRole("dialog", { name: "Paste SVG markup" });
    await dialog.getByRole("textbox").fill("not a drawing");
    await dialog.getByRole("button", { name: "Open pasted markup" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("That does not look like SVG markup.");
    await dialog.getByRole("textbox").fill(square("#cc3300"));
    await dialog.getByRole("button", { name: "Open pasted markup" }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => tool.code(page)).toContain("#c30");
  });

  test("the sprite draws every icon as its own file does", async ({ page }) => {
    const icon = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24">${body}</svg>`;
    const icons: Record<string, string> = {
      plain: icon('<path fill="#0b7a75" d="M3 3h18v18z"/>'),
      rules: icon("<style>.a{fill:#d9480f}rect{fill:#5a7f89}</style><path class='a' d='M3 3h8v8z'/><path class='a' d='M13 13h8v8z'/><rect x='13' y='3' width='8' height='8'/><rect x='3' y='13' width='8' height='8'/>"),
      gradient: icon('<linearGradient id="a"><stop stop-color="#0b7a75"/><stop offset="1" stop-color="#d9480f"/></linearGradient><path fill="url(#a)" d="M3 3h18v18H3z"/>'),
      cut: icon('<clipPath id="a"><circle cx="12" cy="12" r="8"/></clipPath><path clip-path="url(#a)" fill="#0b7a75" d="M3 3h18v18H3z"/>'),
      reuse: icon('<defs><path id="a" d="M3 3h6v6z"/></defs><use href="#a" fill="#0b7a75"/><use href="#a" x="10" y="10" fill="#d9480f"/>'),
    };
    await tool.open(page);
    await tool.give(page, Object.fromEntries(Object.entries(icons).map(([name, svg]) => [`${name}.svg`, svg])));
    await page.getByRole("switch", { name: "Use currentColor" }).uncheck();
    const sprites: Record<string, string> = {};
    for (const [home, label] of [["file", "As a file"], ["page", "Inside the page"]]) {
      await page.getByRole("radio", { name: label }).check();
      sprites[home] = (await contentOf(await tool.save(page, "Save the sprite"))).toString();
    }
    const found: Record<string, number> = {};
    for (const home of ["file", "page"]) {
      const rows = Object.keys(icons).map((name) => {
        const alone = `data:image/svg+xml,${encodeURIComponent(icons[name])}`;
        return `<p><img id="${name}-alone" src="${alone}" width="48" height="48"><svg id="${name}-used" width="48" height="48"><use href="${home === "file" ? "/check/sprite.svg" : ""}#${name}"/></svg></p>`;
      });
      // With the part after the "#", which a pattern for the plain address would not match.
      await page.route(/\/check\/sprite\.svg/, (route) => route.fulfill({ contentType: "image/svg+xml", body: sprites.file }));
      await page.route("**/check/page.html", (route) =>
        route.fulfill({ contentType: "text/html", body: `<!doctype html><style>p{margin:0;height:48px}img,svg{float:left}</style><body style="margin:0;background:#fff">${home === "page" ? sprites.page : ""}${rows.join("")}` }),
      );
      await page.goto("/check/page.html");
      await page.waitForTimeout(500);
      await shoot(page, `sprite-${home}`);
      for (const name of Object.keys(icons)) {
        const [alone, used] = [await page.locator(`#${name}-alone`).screenshot(), await page.locator(`#${name}-used`).screenshot()];
        found[`${name} from the ${home}`] = await unlike(page, alone, used);
      }
      await page.unroute("**/check/page.html");
    }
    report("sprite-homes", found);
    for (const [where, pixels] of Object.entries(found)) expect.soft(pixels, where).toBeLessThan(12);
  });

  test("a double click means one", async ({ page }) => {
    await tool.open(page);
    await tool.give(page, { "one.svg": square("#111111"), "two.svg": square("#222222"), "three.svg": square("#333333") });
    await tool.drawer(page, "Files");
    const list = page.locator(".drawer .files li");
    await expect(list).toHaveCount(4);
    // The cross of the next file moves up to where the first one was.
    await list.getByRole("button", { name: "Remove one.svg" }).dblclick();
    await expect(list).toHaveCount(3);
    await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).click();
    await expect(list).toHaveCount(4);
    let downloads = 0;
    page.on("download", () => (downloads += 1));
    const door = page.getByRole("button", { name: "Download all as ZIP" });
    await door.dblclick();
    await page.waitForTimeout(1500);
    expect(downloads).toBe(1);
    await door.evaluate((button) => button.removeAttribute("data-once"));
    await door.dblclick();
    await expect.poll(() => downloads).toBe(3);
    await page.locator(".rail-edit").dblclick();
    await expect(page.locator(".drawer").getByRole("heading", { name: "Edit" })).toBeVisible();
  });

  test("two hundred files and a name without end", async ({ page }) => {
    test.setTimeout(90_000);
    const problems = watch(page);
    await tool.open(page);
    const long = `${"the-very-long-name-of-an-icon-that-nobody-dared-to-shorten-".repeat(2)}final`;
    const files = Object.fromEntries([[`${long}.svg`, square("#0b7a75")], ...Array.from({ length: 199 }, (_, at) => [`icon-${at}.svg`, square(`#${(at * 4099).toString(16).padStart(6, "0")}`)])]);
    await tool.give(page, files);
    await expect(page.locator(".family-grid li")).toHaveCount(200, { timeout: 30_000 });
    await expect(page.locator(".weight strong")).toBeVisible();
    expect(await overflow(page)).toEqual([]);
    const zip = unzipSync(await contentOf(await tool.save(page, "Download all as ZIP")));
    expect(Object.keys(zip)).toHaveLength(201);
    await page.locator(".family-grid").getByText(long).click();
    await tool.drawer(page, "Files");
    await settle(page, 500);
    await shoot(page, "tool-crowd");
    await page.setViewportSize({ width: 320, height: 640 });
    await settle(page, 500);
    expect(await overflow(page)).toEqual([]);
    await shoot(page, "phone-narrow");
    expect(problems).toEqual([]);
  });
});

test.describe("the other pages", () => {
  test("the weights in the answers are those of the tool", async ({ page }) => {
    await page.goto("/faq/");
    const row = page.getByRole("row", { name: /^Rhinoceros/ });
    const [before, after] = (await row.getByRole("cell").allInnerTexts()).map(plainWeight);
    expect(before).toBeGreaterThan(after);
    await page.getByRole("link", { name: "Exporting" }).click();
    await expect(page.getByRole("heading", { name: "Exporting" })).toBeInViewport();
    await tool.open(page);
    expect(await tool.weight(page)).toBe(after);
  });

  test("the privacy page shows what is kept here, and clears it", async ({ page }) => {
    await page.goto("/privacy/");
    const kept = page.locator(".kept");
    await expect(kept).toContainText("No files at the moment");
    await expect(kept.getByRole("button")).toBeDisabled();
    await tool.open(page);
    await tool.give(page, { "secret-logo.svg": square("#0000ff") });
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("secret-logo.svg");
    await page.waitForTimeout(1200);
    await page.goto("/privacy/");
    await expect(kept).toContainText("1 file with");
    await expect(kept).toContainText("secret-logo.svg");
    await settle(page, 300);
    await shoot(page, "privacy-kept");
    await kept.getByRole("button", { name: "Clear saved work" }).click();
    await expect(kept).toContainText("No files at the moment");
    await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).click();
    await expect(kept).toContainText("secret-logo.svg");
    await kept.getByRole("button", { name: "Clear saved work" }).click();
    await expect(kept).toContainText("No files at the moment");
    await tool.open(page);
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("rhinoceros.svg");
  });

  test("a wrong address shows a point to put back", async ({ page }) => {
    await page.goto("/no-such-page/");
    await settle(page, 400);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await shoot(page, "lost");
    const stage = page.locator(".stage");
    const { x, y, width } = (await stage.boundingBox()) as { x: number; y: number; width: number };
    const at = (left: number, top: number) => ({ x: x + (left * width) / 54, y: y + (top * width) / 54 });
    const [from, to] = [at(53, 26), at(53, 16)];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByRole("status").filter({ hasText: "Much better" })).toBeVisible();
    await page.getByRole("link", { name: "Open the optimiser" }).click();
    await expect(page).toHaveURL(/\/optimize\/$/);
    await page.setViewportSize(sizes.phone);
    await page.goto("/no-such-page/");
    await settle(page, 400);
    expect(await overflow(page)).toEqual([]);
    await shoot(page, "phone-lost");
  });
});
