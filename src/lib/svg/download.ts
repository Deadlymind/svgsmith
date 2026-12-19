import { strToU8, zip, type AsyncZippable } from "fflate";

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before the URL is released.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Saves text as a file. SVG markup should be passed with the type "application/octet-stream":
 * a blob: URL belongs to this site, so a browser that opened an image/svg+xml blob instead of
 * saving it would run any script in the file with this site's permissions.
 */
export function downloadText(text: string, filename: string, type = "text/plain") {
  downloadBlob(new Blob([text], { type: `${type};charset=utf-8` }), filename);
}

export type ZipEntry = { name: string; data: string | Uint8Array; store?: boolean };

export async function buildZip(files: ZipEntry[]): Promise<Blob> {
  const entries: AsyncZippable = {};
  for (const file of files) {
    const bytes = typeof file.data === "string" ? strToU8(file.data) : file.data;
    entries[file.name] = [bytes, { level: file.store ? 0 : 9 }];
  }
  const data = await new Promise<Uint8Array>((resolve, reject) => {
    zip(entries, (error, result) => (error ? reject(error) : resolve(result)));
  });
  return new Blob([data as Uint8Array<ArrayBuffer>], { type: "application/zip" });
}

/** "logo.svg" becomes "logo"; anything unsafe in a file name becomes a dash. */
export function baseName(name: string): string {
  // Only the SVG ending and a ".min" before it are dropped: "v1.2" keeps its ".2", and "logo.min.svg" no
  // longer comes back as "logo.min.min.svg".
  const base = name.replace(/\.svgz?$/i, "").replace(/\.min$/i, "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").trim();
  return base === "" ? "image" : base;
}

/** Makes every name in a list unique by numbering the repeats: logo.svg, logo-2.svg… */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  const taken = new Set(names.map((n) => n.toLowerCase()));
  return names.map((name) => {
    const key = name.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 1) return name;
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : "";
    let index = count;
    let candidate = `${stem}-${index}${ext}`;
    while (taken.has(candidate.toLowerCase())) candidate = `${stem}-${++index}${ext}`;
    taken.add(candidate.toLowerCase());
    return candidate;
  });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or a page without clipboard permission.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}
