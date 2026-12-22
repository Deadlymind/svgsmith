import { t } from "@/i18n";
import { rasterize, canvasToBlob } from "./raster";
import type { ZipEntry } from "./files";

export const FAVICON_SIZES = [
  { size: 16, file: "favicon-16x16.png", note: "Browser tab" },
  { size: 32, file: "favicon-32x32.png", note: "Tab on high-density screens, taskbar" },
  { size: 48, file: "favicon-48x48.png", note: "Windows site shortcut" },
  { size: 96, file: "favicon-96x96.png", note: "Desktop shortcut" },
  { size: 180, file: "apple-touch-icon.png", note: "iPhone and iPad home screen" },
  { size: 192, file: "icon-192.png", note: "Android home screen, web manifest" },
  { size: 512, file: "icon-512.png", note: "Splash screen, web manifest" },
] as const;

export type FaviconSize = (typeof FAVICON_SIZES)[number]["size"];

/** What belongs in the <head> of the page for these files. */
export function faviconHtml(sizes: readonly FaviconSize[]): string {
  const lines = ['<link rel="icon" href="/icon.svg" type="image/svg+xml">'];
  for (const { size, file } of FAVICON_SIZES) {
    if (!sizes.includes(size) || size > 180) continue;
    lines.push(size === 180 ? `<link rel="apple-touch-icon" href="/${file}">` : `<link rel="icon" href="/${file}" sizes="${size}x${size}" type="image/png">`);
  }
  return lines.join("\n");
}

/** Every chosen size as a PNG, the file itself and a text that says where all of it goes. */
export async function faviconFiles(svg: string, sizes: readonly FaviconSize[], background: string | null): Promise<ZipEntry[]> {
  const entries: ZipEntry[] = [{ name: "icon.svg", data: svg }];
  const chosen = FAVICON_SIZES.filter(({ size }) => sizes.includes(size));
  for (const { size, file } of chosen) {
    // iPhones paint transparent icons black.
    const canvas = await rasterize(svg, { width: size, height: size, background: background ?? (size === 180 ? "#ffffff" : null), fit: "contain" });
    entries.push({ name: file, data: new Uint8Array(await (await canvasToBlob(canvas, "image/png")).arrayBuffer()), store: true });
  }
  const manifest = chosen.filter(({ size }) => size >= 192).map(({ size, file }) => ({ src: `/${file}`, sizes: `${size}x${size}`, type: "image/png" }));
  const parts = [
    t("Favicon set made with SVGSmith"),
    t("Put the files in the root of your site and add this to <head>:"),
    faviconHtml(sizes),
  ];
  if (manifest.length) parts.push(t("For an app that can be installed, add these entries to its manifest file:"), `"icons": ${JSON.stringify(manifest, null, 2)}`);
  parts.push(chosen.map(({ file, note }) => `${file}: ${t(note)}`).join("\n"));
  entries.push({ name: "README.txt", data: `${parts.join("\n\n")}\n` });
  return entries;
}
