// The settings of the optimiser, changed in one design and looked for in the other. Runs with both designs behind the
// real web server. The classic design keeps no files: whatever is open there is gone when its page closes.
import { readFile } from "node:fs/promises";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { button, listen, open, shows, stored } from "./both/steps";

const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><!-- made by hand --><path fill="#0b7a75" d="M4.123456 4h15v15z"/></svg>';
/** Opens the icon, or another drawing, under this name as soon as the page listens: `sign` is what shows that it is there. */
const give = (page: Page, name: string, sign: Locator, drawing = icon) =>
  expect(async () => {
    await page.locator('input[type="file"]').first().setInputFiles({ name, mimeType: "image/svg+xml", buffer: Buffer.from(drawing) });
    await expect(sign).toBeVisible({ timeout: 3000 });
  }).toPass();

test("settings chosen in the classic design hold in the new one, and each design keeps its own", async ({ page }) => {
  const faults = listen(page);
  const kept = async () => (await stored(page))["local svgsmith:settings:v1"];
  const there = page.getByRole("slider", { name: "Number precision in decimals" });
  const here = page.getByRole("slider", { name: "Decimals", exact: true });
  const offer = page.locator(".k-toasts").filter({ hasText: "You also changed this in the classic design." });

  // More decimals than usual, and comments stay.
  await open(page, "/optimize/", "classic");
  await give(page, "anvil.svg", there);
  await there.press("ArrowRight");
  await there.press("ArrowRight");
  await expect(there).toHaveAttribute("aria-valuenow", "5");
  await page.getByRole("switch", { name: "Remove comments" }).click();
  const first = await kept();
  expect(first).toContain('"precision":5');
  expect(first).toContain('"removeComments":false');

  // The new design begins with them. What is chosen here stays here.
  await open(page, "/optimize/", "new");
  await expect(here).toHaveValue("5");
  await give(page, "tongs.svg", page.getByRole("region", { name: "Optimised markup of tongs.svg" }));
  await expect(page.getByRole("region", { name: "Optimised markup of tongs.svg" })).toContainText("made by hand");
  await here.press("ArrowLeft");
  await expect(here).toHaveValue("4");
  await page.waitForTimeout(1500);
  expect(await kept()).toBe(first);

  // Once more over there. A file is open here by now, so the change is offered and not simply made.
  await open(page, "/optimize/", "classic");
  await give(page, "anvil.svg", there);
  await expect(there).toHaveAttribute("aria-valuenow", "5");
  await there.press("ArrowRight");
  await expect(there).toHaveAttribute("aria-valuenow", "6");
  const second = await kept();
  await open(page, "/optimize/", "new");
  await expect(offer).toBeVisible();
  await expect(here).toHaveValue("4");
  await offer.getByRole("button", { name: "Open that version" }).click();
  await expect(here).toHaveValue("6");
  await page.waitForTimeout(1500);

  // It comes once, the file is still open, and the classic design has kept its entry letter by letter.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("tongs.svg");
  await expect(here).toHaveValue("6");
  await page.waitForTimeout(1500);
  await expect(offer).toHaveCount(0);
  expect(await kept()).toBe(second);
  expect(faults).toEqual([]);
});

test("a file that is open in the classic design stays open when the design changes", async ({ page, context }) => {
  await open(page, "/optimize/", "classic");
  await give(page, "anvil.svg", page.getByRole("region", { name: "Result for anvil.svg" }));
  const opened = context.waitForEvent("page");
  await button(page, "classic").filter({ visible: true }).first().click();
  const beside = await opened;
  await shows(beside, "new");
  expect(new URL(beside.url()).pathname).toBe("/optimize/");
  await expect(page.getByRole("region", { name: "Result for anvil.svg" })).toBeVisible();
  await shows(page, "classic");
});

test("symbols, moving parts and tiny drawings come out of the classic design whole", async ({ page }) => {
  const faults = listen(page);
  const made = async (name: string, drawing: string) => {
    await open(page, "/optimize/", "classic");
    const result = page.getByRole("region", { name: `Result for ${name}` });
    await give(page, name, result, drawing);
    const button = result.getByRole("button", { name: "Download SVG" });
    await expect(button).toBeEnabled();
    const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
    return readFile(await download.path(), "utf8");
  };
  const xmlns = 'xmlns="http://www.w3.org/2000/svg"';
  // A sheet of symbols shows nothing by itself. It used to come back as an empty file, "identical to the original".
  const sheet = await made("sheet.svg", `<svg ${xmlns} style="display:none"><symbol id="anvil" viewBox="0 0 24 24"><path d="M4 4h16v6H4z"/></symbol><symbol id="tongs" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/></symbol></svg>`);
  for (const part of ['id="anvil"', 'id="tongs"', "<path", "<circle"]) expect(sheet).toContain(part);
  // A bar without a height that grows later, and the link of the animation to it.
  const bar = await made("bar.svg", `<svg ${xmlns} viewBox="0 0 24 24"><rect id="bar" x="4" y="2" width="6" height="0" fill="#0b7a75"/><animate href="#bar" attributeName="height" values="0;20;0" dur="2s" repeatCount="indefinite"/></svg>`);
  const [, id] = /<rect[^>]* id="([^"]+)"/.exec(bar) ?? [];
  expect(id).toBeTruthy();
  expect(bar).toContain(`href="#${id}"`);
  // Three decimals are too few where the whole picture is one unit wide.
  expect(await made("tiny.svg", `<svg ${xmlns} viewBox="0 0 1 1"><path d="M0.12345 0.23456 L0.87654 0.54321 L0.33333 0.98765 Z"/></svg>`)).toContain(".1235");
  expect(faults).toEqual([]);
});
