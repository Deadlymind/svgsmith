// The settings of the optimiser, changed in one design and looked for in the other. Runs with both designs behind the
// real web server. The classic design keeps no files: whatever is open there is gone when its page closes.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { button, listen, open, shows, stored } from "./both/steps";

const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><!-- made by hand --><path fill="#0b7a75" d="M4.123456 4h15v15z"/></svg>';
/** Opens the icon under this name, as soon as the page listens: `sign` is what shows that it is there. */
const give = (page: Page, name: string, sign: Locator) =>
  expect(async () => {
    await page.locator('input[type="file"]').first().setInputFiles({ name, mimeType: "image/svg+xml", buffer: Buffer.from(icon) });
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
