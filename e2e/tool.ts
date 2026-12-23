// The steps that the tests of SVGSmith share.
import { readFileSync } from "node:fs";
import type { Download, Page } from "@playwright/test";
import { settle } from "./site";

export const bytes = (text: string) => Buffer.byteLength(text);
export const contentOf = async (download: Download) => readFileSync(await download.path());
/** How many pixels of two pictures differ in a way one can see. */
export const unlike = (page: Page, one: Buffer, two: Buffer) =>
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

export const plainWeight = (text: string) => Number(text.replace(/\D/g, ""));
export const tool = {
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
  /** Where the points are on the screen, or the ends of their handles. */
  points: (page: Page, which: "point" | "tip" = "point") =>
    page.locator(".canvas svg.marks").last().evaluate((svg, part) => {
      const { left, top, width, height } = svg.getBoundingClientRect();
      const [x0, y0, w, h] = (svg.getAttribute("viewBox") ?? "0 0 1 1").split(" ").map(Number);
      const d = svg.querySelector(`.marks-${part}:not(.under)`)?.getAttribute("d") ?? "";
      return [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: left + ((Number(x) - x0) * width) / w, y: top + ((Number(y) - y0) * height) / h }));
    }, which),
};
export const square = (colour: string, size = 24) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><!-- made by hand --><rect x="4.00001" y="4" width="${size - 8}" height="${size - 8}" fill="${colour}"/></svg>`;
