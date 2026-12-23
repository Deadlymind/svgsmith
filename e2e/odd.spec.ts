// Files as they come from the real world: hostile, odd or huge. What leaves the page must look like what came in, or say so.
import { gzipSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import { report, settle, shoot, watch } from "./site";
import { bytes, contentOf, plainWeight, square, tool, unlike } from "./tool";

const svg = (body: string, attributes = 'viewBox="0 0 24 24"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${body}</svg>`;
const verdict = (page: Page) => page.locator(".verdict");
const toasts = (page: Page) => page.locator(".k-toasts");

test("whatever an opened file tries, nothing of it runs and nothing is asked for", async ({ page }) => {
  const wanted: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("example.invalid")) wanted.push(request.url());
  });
  page.on("popup", () => wanted.push("a window"));
  const problems = watch(page);
  const far = "https://example.invalid";
  const hostile = `<?xml version="1.0"?>
<?xml-stylesheet href="${far}/pi.css"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:h="http://www.w3.org/1999/xhtml" viewBox="0 0 80 80" onload="window.ran='load'">
<script>window.ran='script'</script><script href="${far}/a.js"/><h:script>window.ran='html'</h:script>
<style>@import url("${far}/font.css?family=A:wght@400;700"); .one{fill:#0b7a75} .two{fill:url(${far}/g.svg#g) #d9480f} @font-face{font-family:F;src:url(${far}/f.woff2)}</style>
<rect class="one" width="40" height="40" onclick="window.ran='click'"/><rect class="two" x="40" width="40" height="40"/>
<image href="${far}/i.png" width="9" height="9"/><image xlink:href="//example.invalid/j.png" width="9" height="9"/><use href="${far}/u.svg#u"/><image href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' onload='parent.ran=1'/%3E" width="9" height="9"/>
<a href="javascript:window.ran='link'"><path d="M0 40h40v40z"/></a>
<a href="#one"><animate attributeName="href" values="javascript:window.ran='animate'" dur="1s" fill="freeze"/><circle cx="60" cy="60" r="9"/></a>
<rect y="70" width="9" height="9" style="fill:image-set(url(${far}/k.png) 1x);mask:url('${far}/m.svg#m')"><set attributeName="onclick" to="window.ran='set'"/></rect>
<foreignObject width="20" height="20"><h:iframe src="${far}/f.html"/><h:img src="${far}/h.png" onerror="window.ran='error'"/><h:div style="background:url(${far}/bg.png)">x</h:div></foreignObject>
</svg>`;
  await tool.open(page);
  await tool.give(page, { "hostile.svg": hostile });
  await expect(page.locator(".notice").filter({ hasText: "Stripped" })).toBeVisible();
  await expect(verdict(page)).not.toContainText(/…$/, { timeout: 20_000 });
  // What was left is safe, and the colour that stood behind the outside address is there.
  // A picture inside a picture never runs anything, so what is embedded as data stays as it is.
  expect((await tool.code(page)).replace(/data:[^"]*/g, "data:")).not.toMatch(/<\w*:?script|javascript:|example\.invalid|\son\w+=|"on\w+"/i);
  expect(await tool.code(page)).toContain("#d9480f");
  const everywhere = async () => {
    for (const mode of ["Slider", "Side by side", "Difference", "Points"]) {
      await page.getByRole("radio", { name: mode, exact: true }).check();
      await page.waitForTimeout(150);
    }
    await tool.drawer(page, "Edit");
    await tool.drawer(page, "Export");
    for (const kind of ["Component", "Data URI", "Favicons", "Android", "Image"]) await page.locator(".drawer").getByRole("radio", { name: kind, exact: true }).first().check();
    await tool.save(page, /^Download PNG/);
    await tool.drawer(page, "Steps");
  };
  await everywhere();
  await page.locator(".switches").getByRole("switch", { name: "Strip scripts and external references" }).uncheck();
  await expect.poll(() => tool.code(page)).toContain("<script");
  await everywhere();
  // The same as one of several files: in the grid, in the sprite and in its pictures.
  await tool.give(page, { "good.svg": square("#0000ff"), "fine.svg": square("#00aa00") });
  await expect(page.locator(".family-grid li")).toHaveCount(3);
  await page.getByRole("radio", { name: "In your page" }).check();
  await settle(page, 800);
  expect(await page.evaluate(() => (window as { ran?: string }).ran)).toBeUndefined();
  expect(wanted).toEqual([]);
  expect(problems).toEqual([]);
});

test("a library of symbols stays whole, and words keep the blanks between them", async ({ page }) => {
  await tool.open(page);
  await tool.give(page, { "library.svg": svg('<symbol id="hammer" viewBox="0 0 24 24"><path d="M3 3h18v6H3z"/></symbol><symbol id="tongs" viewBox="0 0 24 24"><path d="M9 3h6v18H9z"/></symbol>', 'style="display:none"') });
  await expect(verdict(page)).toContainText("Pixel check: all 2 symbols look the same", { timeout: 20_000 });
  expect((await tool.code(page)).match(/<symbol id="(?:hammer|tongs)"/g)).toHaveLength(2);
  await tool.give(page, { "words.svg": svg('<text x="4" y="24" font-size="12">Hello <tspan font-weight="700">World</tspan> <tspan fill="#d9480f">again</tspan></text>', 'viewBox="0 0 200 40"') });
  await expect.poll(() => tool.code(page)).toContain("World");
  expect((await tool.code(page)).replace(/<[^>]+>/g, "")).toBe("Hello World again");
});

test("says what was taken out of a file, and keeps it when asked", async ({ page }) => {
  await tool.open(page);
  await tool.give(page, { "badge.svg": svg('<path d="M4 4h16v16H4z" fill="#0b7a75"/><path display="none" d="M1 1h2v5H1z"/>') });
  const notice = page.locator(".notice").filter({ hasText: "Taken out of the file: 1 hidden shape" });
  await expect(notice).toBeVisible();
  await settle(page, 300);
  await shoot(page, "odd-taken");
  await notice.getByRole("button", { name: "Put back" }).click();
  await expect.poll(() => tool.code(page)).toContain("M1 1h2v5H1z");
  await expect(notice).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(notice).toBeVisible();
});

test("finds out why a result looks different, and puts it right", async ({ page }) => {
  await tool.open(page);
  await tool.give(page, { "thin.svg": svg('<path fill="none" stroke="#10302c" stroke-width=".4" d="M3.45 3.45h17.1v17.1H3.45z"/><path d="M7.45 7.45h3v9h-3zm6 0h3v9h-3z"/>') });
  await expect(verdict(page)).toHaveAttribute("data-verdict", "same", { timeout: 20_000 });
  const slider = page.getByRole("slider", { name: "Decimals" });
  await slider.focus();
  await page.keyboard.press("Home");
  await expect(verdict(page)).toHaveAttribute("data-verdict", "different", { timeout: 20_000 });
  const notice = page.locator(".notice").filter({ hasText: "The result does not look like the original." });
  await settle(page, 300);
  await shoot(page, "odd-different");
  await notice.getByRole("button", { name: "Find the cause" }).click();
  await expect(toasts(page)).toContainText("It was the rounding.", { timeout: 30_000 });
  await expect(verdict(page)).toHaveAttribute("data-verdict", /same|traces/, { timeout: 20_000 });
  await expect(notice).toHaveCount(0);
  await expect(slider).not.toHaveValue("0");
  // It is one step of undo.
  await page.keyboard.press("Control+z");
  await expect(slider).toHaveValue("0");
});

test("a large file says what is being done with it", async ({ page }) => {
  test.setTimeout(150_000);
  let seed = 7;
  const next = (most: number) => {
    seed = (seed * 16807) % 2147483647;
    return ((seed / 2147483647) * most).toFixed(5);
  };
  const lines = Array.from({ length: 9000 }, () => `<path d="M ${next(900)} ${next(900)} c ${next(20)} ${next(20)} ${next(30)} ${next(30)} ${next(40)} ${next(20)}" fill="none" stroke="#${next(0.9).slice(2)}0"/>`);
  const large = svg(lines.join("\n"), 'viewBox="0 0 960 960"');
  expect(bytes(large)).toBeGreaterThan(900_000);
  await tool.open(page);
  await tool.drawer(page, "Steps");
  if (!(await page.locator(".drawer").count())) await tool.drawer(page, "Steps");
  await tool.give(page, { "large.svg": large });
  await expect(page.locator(".notice").filter({ hasText: "A large file takes a moment. Now:" })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".drawer")).not.toContainText("Open a file to see what each step saves");
  await expect(page.locator(".drawer")).not.toContainText("found nothing to do");
  await shoot(page, "odd-large");
  const began = Date.now();
  await expect.poll(() => tool.weight(page), { timeout: 120_000 }).toBeLessThan(bytes(large));
  await expect(page.locator(".notice").filter({ hasText: "A large file takes a moment." })).toHaveCount(0);
  report("large-file", { bytes: bytes(large), after: await tool.weight(page), seconds: (Date.now() - began) / 1000 });
  await expect(verdict(page)).toHaveAttribute("data-verdict", /same|traces/, { timeout: 60_000 });
});

test("the lines for a page draw every icon of the sprite when they are pasted", async ({ page }) => {
  const sized = (body: string) => svg(body, 'width="48" height="48" viewBox="0 0 24 24"');
  const fade = (from: string, to: string) => sized(`<linearGradient id="a"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient><path class="b" fill="url(#a)" d="M3 3h18v18H3z"/>`);
  // The same name twice, names with blanks and letters from elsewhere, the same id and the same class in all of them.
  const icons: [name: string, text: string][] = [
    ["Heat Treat.svg", fade("#0b7a75", "#d9480f")],
    ["heat-treat.svg", fade("#c0009a", "#ffb67c")],
    ["heat-treat.svg", sized("<style>.b{fill:#5a7f89}svg>g>path{stroke:#d9480f}</style><g><path class='b' stroke-width='2' d='M5 5h14v14z'/></g>")],
    ["Größe 1 (neu).svg", sized('<clipPath id="a"><circle cx="12" cy="12" r="8"/></clipPath><path clip-path="url(#a)" fill="#0b7a75" d="M3 3h18v18H3z"/>')],
  ];
  await tool.open(page);
  await page.locator('input[type="file"]').setInputFiles(icons.map(([name, text]) => ({ name, mimeType: "image/svg+xml", buffer: Buffer.from(text) })));
  await expect(page.locator(".family-grid li")).toHaveCount(4);
  await page.getByRole("switch", { name: "Use currentColor" }).uncheck();
  await expect(page.locator(".sprite [role=status]")).toContainText("Pixel check: all 4 symbols look the same", { timeout: 20_000 });
  const found: Record<string, number> = {};
  for (const [home, label] of [["file", "As a file"], ["page", "Inside the page"]]) {
    await page.getByRole("radio", { name: label }).check();
    await page.getByRole("radio", { name: "Sprite", exact: true }).check();
    const sheet = (await contentOf(await tool.save(page, "Save the sprite"))).toString();
    await page.getByRole("radio", { name: "In your page" }).check();
    const symbols = page.locator(".symbols button");
    await expect(symbols).toHaveCount(4);
    const lines: string[] = [];
    for (let at = 0; at < 4; at += 1) {
      await symbols.nth(at).click();
      lines.push(await page.getByRole("region", { name: "Code for one icon" }).innerText());
    }
    expect(new Set(lines).size).toBe(4);
    const other = await page.context().newPage();
    await other.route(/\/check\/sprite\.svg/, (route) => route.fulfill({ contentType: "image/svg+xml", body: sheet }));
    await other.route("**/check/page.html", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><meta charset="utf-8"><style>p{margin:0;height:48px}img,p>svg{float:left}</style><body style="margin:0;background:#fff">${home === "page" ? sheet : ""}${icons.map(([, text], at) => `<p><img id="alone-${at}" src="data:image/svg+xml,${encodeURIComponent(text)}" width="48" height="48"><span id="used-${at}">${lines[at]}</span></p>`).join("")}`,
      }),
    );
    await other.goto("/check/page.html");
    await other.waitForTimeout(500);
    await shoot(other, `odd-pasted-${home}`);
    for (const [at, [name]] of icons.entries()) {
      const [alone, used] = [await other.locator(`#alone-${at}`).screenshot(), await other.locator(`#used-${at} svg`).screenshot()];
      found[`${at} ${name} from the ${home}`] = await unlike(other, alone, used);
    }
    await other.close();
  }
  report("sprite-lines", found);
  for (const [where, pixels] of Object.entries(found)) expect.soft(pixels, where).toBeLessThan(12);
});

test("an icon of several colours keeps them in a sprite that follows the text", async ({ page }) => {
  await tool.open(page);
  await tool.give(page, { "flag.svg": svg('<path fill="#0b7a75" d="M3 3h9v18H3z"/><path fill="#d9480f" d="M12 3h9v18h-9z"/>'), "plain.svg": svg('<path fill="#123456" d="M3 3h18v18z"/>'), "black.svg": svg('<path d="M3 3h18v18z"/>') });
  await expect(page.locator(".sprite")).toContainText("1 file has several colours and keeps them: flag.svg");
  const sprite = (await contentOf(await tool.save(page, "Save the sprite"))).toString();
  expect(sprite).toMatch(/#0b7a75/);
  expect(sprite).toMatch(/#d9480f/);
  expect(sprite).not.toContain("#123456");
  expect(sprite.match(/currentColor/g)).toHaveLength(2);
});

test("a drawing that is as dark as the board gets a light film", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await tool.open(page);
  const light = () => page.locator(".canvas").first().evaluate((board) => (getComputedStyle(board).backgroundColor.match(/[\d.]+/g) ?? []).slice(0, 3).reduce((sum, part) => sum + Number(part), 0));
  const usual = await light();
  await tool.give(page, { "black.svg": svg('<path d="M3 3h18v18H3z"/>') });
  await expect(verdict(page)).toHaveAttribute("data-verdict", "same", { timeout: 20_000 });
  expect(await light()).toBeGreaterThan(600);
  await settle(page, 300);
  await shoot(page, "odd-dark");
  // A bright one leaves the board as it is.
  await tool.give(page, { "bright.svg": svg('<path fill="#ffd9b8" d="M3 3h18v18H3z"/>') });
  await expect(verdict(page)).toHaveAttribute("data-verdict", "same", { timeout: 20_000 });
  await expect.poll(light).toBe(usual);
});

test("the gzipped size is the one a web server sends", async ({ page }) => {
  await tool.open(page);
  const code = await tool.code(page);
  const shown = Number(/([\d,]+) gzipped/.exec(await page.locator(".code-head p").innerText())?.[1].replace(/,/g, "") ?? Number.NaN);
  const real = gzipSync(code).length;
  expect(Math.abs(shown - real), `${shown} shown, ${real} sent`).toBeLessThanOrEqual(real / 100);
});

test("the edit tools name the colours one can see, and say when there is nothing to change", async ({ page }) => {
  await tool.open(page);
  await tool.drawer(page, "Edit");
  await expect(page.locator(".drawer .colour")).toHaveCount(7);
  await tool.give(page, { "filled.svg": svg('<path fill="#0b7a75" d="M3 3h18v18z"/>') });
  await expect(page.locator(".drawer .colour")).toHaveCount(1);
  await page.locator(".drawer").getByRole("button", { name: "Apply" }).click();
  await expect(toasts(page)).toContainText("This SVG has no strokes to change.");
});

test("a point added on a round line leaves the line as round as it was", async ({ page }) => {
  await tool.open(page);
  await tool.give(page, { "round.svg": svg('<path fill="none" stroke="#0b7a75" d="M4 12a8 8 0 0 1 16 0"/>') });
  await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("round.svg");
  const from = (await tool.points(page)).sort((a, b) => a.x - b.x)[0];
  await page.mouse.click(from.x, from.y);
  await expect(page.getByRole("group", { name: "Point" })).toBeVisible();
  await page.keyboard.press("Insert");
  await page.getByRole("radio", { name: "Source" }).check();
  const field = page.getByRole("textbox", { name: "Source of round.svg" });
  await expect(field).toHaveValue(/ d="M4 12[^"]*"/);
  const d = / d="([^"]*)"/.exec(await field.inputValue())?.[1] ?? "";
  // Two arcs of seven numbers each, and no curve. The letter need not be said twice.
  expect(d.match(/-?\d*\.?\d+/g), d).toHaveLength(2 + 7 + 7);
  expect(d).toMatch(/^M[^a-z]*A[^b-y]*$/i);
  await field.press("Escape");
  await expect(verdict(page)).toHaveAttribute("data-verdict", "same", { timeout: 20_000 });
});

test("a change that is undone faster than it was worked out does not come back", async ({ page }) => {
  test.setTimeout(150_000);
  // Counts what the optimiser has finished, so that the test knows when the answer nobody wants any more is there.
  await page.addInitScript(() => {
    const counted = window as unknown as { finished: number; Worker: typeof Worker };
    counted.finished = 0;
    counted.Worker = class extends Worker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.addEventListener("message", ({ data }) => {
          if (!("step" in data)) counted.finished += 1;
        });
      }
    };
  });
  const finished = () => page.evaluate(() => (window as unknown as { finished: number }).finished);
  await tool.open(page);
  // Work for a good moment, and too much for the ruler to try all its stops.
  const lines = Array.from({ length: 3200 }, (_, index) => `<path fill="none" stroke="#0b7a75" stroke-width=".2" d="M${((index % 60) * 0.8 + 0.12345).toFixed(5)} ${(Math.floor(index / 60) * 0.8 + 0.54321).toFixed(5)}c.123456 .234567 .345678 .056789 .467891 .278912l.100011 .200022"/>`).join("");
  await tool.give(page, { "busy.svg": svg(lines, 'viewBox="0 0 48 44"') });
  await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("busy.svg");
  const busy = page.locator(".weight");
  await expect(busy).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
  await expect(verdict(page)).toHaveAttribute("data-verdict", "same", { timeout: 30_000 });
  const [weight, before] = [await tool.weight(page), await finished()];
  await page.getByRole("slider", { name: "Decimals" }).press("ArrowLeft");
  await expect(busy).toHaveAttribute("aria-busy", "true");
  // A large file waits a moment for the next change before it is begun.
  await page.waitForTimeout(350);
  await page.keyboard.press("Control+z");
  await expect(busy).toHaveAttribute("aria-busy", "false");
  expect(await finished(), "undone before the optimiser was done").toBe(before);
  await expect.poll(finished, { timeout: 30_000 }).toBe(before + 1);
  await settle(page, 600);
  await expect(busy).toHaveAttribute("aria-busy", "false");
  expect(await tool.weight(page)).toBe(weight);
  await expect(verdict(page)).toHaveAttribute("data-verdict", "same");

  // A search that takes long gives way to whoever moves the ruler in the meantime.
  const slider = page.getByRole("slider", { name: "Decimals" });
  const chosen = Number(await slider.inputValue()) + 1;
  await page.getByRole("button", { name: "Find the fewest decimals" }).click();
  await expect(page.getByRole("button", { name: /^Trying \d decimals?/ })).toBeVisible();
  await slider.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Find the fewest decimals" })).toBeEnabled({ timeout: 40_000 });
  await settle(page, 600);
  await expect(slider).toHaveValue(String(chosen));
  await expect(page.getByText(/decimals? (is|are) enough/)).toHaveCount(0);
});

test("settings stay as they were left, also over the drawing the page opens with", async ({ page }) => {
  await tool.open(page);
  const slider = page.getByRole("slider", { name: "Decimals" });
  // A change that is taken back again: from now on even the opening drawing is kept as work.
  await page.getByRole("application").focus();
  await page.keyboard.press("PageDown");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeEnabled();
  await page.keyboard.press("Control+z");
  await settle(page, 1200);
  await tool.open(page);
  await expect(slider).toHaveValue("3");
  await slider.press("ArrowRight");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("5");
  await settle(page, 1200);
  await tool.open(page);
  await expect(slider).toHaveValue("5");
});

test("a drag is one step, whichever way it begins and whatever is pressed in the middle of it", async ({ page }) => {
  await tool.open(page);
  const name = page.getByRole("textbox", { name: "Name of the file" });
  const code = () => tool.code(page);
  // The rim of an ellipse goes along its axis only. This drag begins across it, where nothing changes.
  await tool.give(page, { "egg.svg": svg('<ellipse cx="12" cy="12" rx="6" ry="4" fill="#0b7a75"/>') });
  await expect(name).toHaveValue("egg.svg");
  await expect.poll(code).toContain('rx="6"');
  const rim = (await tool.points(page, "tip")).sort((a, b) => b.x - a.x)[0];
  await page.mouse.move(rim.x, rim.y);
  await page.mouse.down();
  await page.mouse.move(rim.x, rim.y + 16, { steps: 4 });
  await page.mouse.move(rim.x + 30, rim.y + 16, { steps: 4 });
  await page.mouse.up();
  await expect.poll(code).toContain('ry="4"');
  await expect.poll(code).not.toContain('rx="6"');
  // Back goes the drag, and not the file.
  await page.keyboard.press("Control+z");
  await expect.poll(code).toContain('rx="6"');
  await expect(name).toHaveValue("egg.svg");

  // Ctrl+Z while the point is still held takes the drag back for good.
  const box = 'd="M6 6h12v12H6z"';
  await tool.give(page, { "box.svg": svg(`<path fill="#0b7a75" ${box}/>`) });
  await expect(name).toHaveValue("box.svg");
  await expect.poll(code).toContain(box);
  const [corner] = await tool.points(page);
  await page.mouse.move(corner.x, corner.y);
  await page.mouse.down();
  await page.mouse.move(corner.x - 20, corner.y - 20, { steps: 4 });
  await expect.poll(code).not.toContain(box);
  await page.keyboard.press("Control+z");
  await expect.poll(code).toContain(box);
  await page.mouse.move(corner.x - 40, corner.y - 30, { steps: 4 });
  await page.mouse.up();
  await settle(page, 300);
  expect(await code()).toContain(box);
  await expect(name).toHaveValue("box.svg");
  // It can still be had again.
  await page.keyboard.press("Control+Shift+z");
  await expect.poll(code).not.toContain(box);
  await expect(name).toHaveValue("box.svg");
});

test("a crop that takes a moment is not written into the file opened after it", async ({ page }) => {
  // While `slow` is set, drawings take as long to read as in a file of several megabytes.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLImageElement.prototype, "onload", {
      set(this: HTMLImageElement, then: () => void) {
        this.addEventListener("load", () => setTimeout(then, (window as unknown as { slow?: boolean }).slow ? 1200 : 0));
      },
    });
  });
  const [first, second] = [svg('<path fill="#0b7a75" d="M8 8h8v8H8z"/>'), svg('<path fill="#d9480f" d="M4 4h16v9H4z"/>')];
  const change = async (name: string) => {
    await page.getByRole("button", { name: "Switch to another file" }).click();
    await page.locator(".menu:popover-open").getByRole("button", { name }).click();
    await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue(name);
  };
  const source = async (name: string) => {
    await page.getByRole("radio", { name: "Source" }).check();
    return page.getByRole("textbox", { name: `Source of ${name}` });
  };
  await tool.open(page);
  await tool.give(page, { "first.svg": first, "second.svg": second });
  await change("first.svg");
  await tool.drawer(page, "Edit");
  const crop = page.locator(".drawer").getByRole("button", { name: "Crop to content" });
  await page.evaluate(() => Object.assign(window, { slow: true }));
  await crop.click();
  await change("second.svg");
  await page.waitForTimeout(2000);
  await expect(await source("second.svg")).toHaveValue(second);
  await change("first.svg");
  await expect(await source("first.svg")).toHaveValue(first);
  // Whoever waits gets it.
  await crop.click();
  await expect(await source("first.svg")).toHaveValue(/viewBox="8 8 8 8"/);
});

test("moving the ruler does not cost the weights at its other stops", async ({ page }) => {
  await tool.open(page);
  await tool.give(page, { "leaf.svg": svg('<path fill="#0b7a75" d="M4.123456 5.234567c3.345678 1.456789 7.567891 2.678912 11.789123 1.891234l2.912345 9.123456z"/>') });
  await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("leaf.svg");
  const weights = page.locator(".ruler-stops small");
  // The stops are tried one after the other. The ruler moves in the middle of that.
  await expect.poll(() => weights.count(), { timeout: 20_000, intervals: [20] }).toBeGreaterThan(1);
  const slider = page.getByRole("slider", { name: "Decimals" });
  await slider.press("ArrowLeft");
  await expect(weights).toHaveCount(9, { timeout: 20_000 });
  // And every one of them is what the file really weighs there.
  const told = (await weights.allInnerTexts()).map(plainWeight);
  await slider.press("Home");
  for (const [stop, weight] of told.entries()) {
    if (stop) await slider.press("ArrowRight");
    await expect(slider).toHaveValue(String(stop));
    await expect.poll(async () => bytes(await tool.code(page))).toBe(weight);
  }
});

/** How many pixels of a picture are painted, as the side of a square. */
const paintedSide = (page: Page, picture: Buffer) =>
  page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d") as OffscreenCanvasRenderingContext2D;
    context.drawImage(bitmap, 0, 0);
    return Math.sqrt(context.getImageData(0, 0, bitmap.width, bitmap.height).data.filter((value, index) => index % 4 === 3 && value > 127).length);
  }, picture.toString("base64"));

test("a drawing smaller than half a pixel is compared, edited and exported like any other", async ({ page }) => {
  await tool.open(page);
  await tool.give(page, { "tiny.svg": svg('<path fill="#0b7a75" d="M.0043 .0043h.0154v.0154h-.0154z"/>', 'viewBox="0 0 .024 .024"') });
  await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("tiny.svg");
  await expect(verdict(page)).toHaveAttribute("data-verdict", "same", { timeout: 20_000 });

  // The corners are 0.0154 of 0.024 units apart, and that is where their marks stand.
  const [one, two] = await tool.points(page);
  const across = (await page.locator(".canvas svg.marks").last().boundingBox())?.width ?? 0;
  expect((two.x - one.x) / across).toBeCloseTo(0.0154 / 0.024, 3);
  await page.mouse.click(one.x, one.y);
  const point = page.getByRole("group", { name: "Point" });
  await expect(point.getByLabel("X")).toHaveValue("0.0043");
  await page.keyboard.press("ArrowRight");
  await expect(point.getByLabel("X")).not.toHaveValue("0.0043");
  await page.keyboard.press("Control+z");
  await expect(point.getByLabel("X")).toHaveValue("0.0043");
  await page.keyboard.press("Escape");

  // A picture 200 pixels wide shows a square of 128.33 pixels.
  await tool.drawer(page, "Export");
  const drawer = page.locator(".drawer");
  await drawer.getByLabel("Width (px)").fill("200");
  expect(await paintedSide(page, await contentOf(await tool.save(page, /^Download PNG/)))).toBeCloseTo((0.0154 / 0.024) * 200, 0);

  await tool.drawer(page, "Edit");
  await drawer.getByRole("button", { name: "Crop to content" }).click();
  await expect(drawer.getByLabel("Left", { exact: true })).toHaveValue("0.0043");
  await expect(drawer.getByLabel("Width", { exact: true }).first()).toHaveValue("0.0154");
  await expect(verdict(page)).toHaveAttribute("data-verdict", "same", { timeout: 20_000 });
});

test("a map that is twenty million units wide is exported whole", async ({ page }) => {
  await tool.open(page);
  // The last tenth of it, where the browser no longer draws when it is told the real size.
  await tool.give(page, { "map.svg": svg('<path fill="#0b7a75" d="M18000000 18000000h2000000v2000000h-2000000z"/>', 'viewBox="0 0 20000000 20000000"') });
  await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("map.svg");
  await expect(verdict(page)).toHaveAttribute("data-verdict", "same", { timeout: 20_000 });
  await tool.drawer(page, "Export");
  await page.locator(".drawer").getByLabel("Width (px)").fill("200");
  expect(await paintedSide(page, await contentOf(await tool.save(page, /^Download PNG/)))).toBeCloseTo(20, 0);
});

test("the Android export names everything it had to leave out", async ({ page }) => {
  await tool.open(page);
  await tool.give(page, { "rich.svg": svg('<filter id="f"><feGaussianBlur stdDeviation="1"/></filter><path filter="url(#f)" fill="#0b7a75" d="M3 3h9v9z"/><path fill="none" stroke="#d9480f" stroke-dasharray="2 1" d="M3 20h18"/><text x="3" y="16" font-size="4">word</text>') });
  await expect(page.getByRole("textbox", { name: "Name of the file" })).toHaveValue("rich.svg");
  await tool.drawer(page, "Export");
  const drawer = page.locator(".drawer");
  await drawer.getByRole("radio", { name: "Android" }).check();
  for (const said of ["Text, pictures and repeated symbols were left out.", "Filters were left out.", "Dashed lines became solid."]) await expect(drawer).toContainText(said);
  await expect(drawer).not.toContainText("Patterns were left out.");
  await expect(drawer.locator("pre")).toContainText("android:pathData");
});

test("two drawings pasted one after the other do not share a name", async ({ page }) => {
  await tool.open(page);
  const paste = (markup: string) =>
    page.evaluate((text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, markup);
  const name = page.getByRole("textbox", { name: "Name of the file" });
  await paste(square("#336699"));
  await expect(name).toHaveValue("pasted.svg");
  await paste(square("#993366"));
  await expect(name).toHaveValue("pasted-2.svg");
  // The same drawing once more is the one that is there already.
  await paste(square("#336699"));
  await expect(name).toHaveValue("pasted.svg");
  await tool.drawer(page, "Files");
  await expect(page.locator(".drawer .files li")).toHaveCount(3);
});

test("the settings of the classic design are taken over, and stay as they are over there", async ({ page }) => {
  const entry = "svgsmith:settings:v1";
  // Written by the classic design of the online version, in its own order.
  const classic = JSON.stringify({ sanitize: true, precision: 5, multipass: true, pretty: true, plugins: { removeComments: false } });
  const kept = () => page.evaluate((name) => localStorage.getItem(name), entry);
  await page.goto("/privacy/");
  await page.evaluate(([name, value]) => localStorage.setItem(name, value), [entry, classic]);
  await tool.open(page);
  const slider = page.getByRole("slider", { name: "Decimals" });
  await expect(slider).toHaveValue("5");
  await expect(page.locator(".drawer").getByRole("switch", { name: "Remove comments" })).not.toBeChecked();
  await slider.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveValue("4");
  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page, 700);
  await expect(slider).toHaveValue("4");
  expect(await kept()).toBe(classic);
  // Changed over there while a file is open here: a message offers it, and Undo takes it back.
  await tool.give(page, { "mine.svg": square("#0000ff") });
  await page.waitForTimeout(1200);
  await page.evaluate(([name, value]) => localStorage.setItem(name, value), [entry, classic.replace('"precision":5', '"precision":1')]);
  await page.reload();
  await expect(toasts(page)).toContainText("You also changed this in the classic design.");
  await expect(slider).toHaveValue("4");
  await toasts(page).getByRole("button", { name: "Open that version" }).click();
  await expect(slider).toHaveValue("1");
  await page.keyboard.press("Control+z");
  await expect(slider).toHaveValue("4");
});
