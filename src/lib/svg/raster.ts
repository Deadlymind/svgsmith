import { ensureXmlns, num, parseSvg, readDimensions, serializeSvg, type ViewBox } from "./parse";

/**
 * The URL every preview and every rasterisation uses.
 *
 * An SVG shown through <img> (or drawn from an Image) runs in the browser's restricted image
 * mode: scripts and event handlers do not run and nothing it references is fetched. A data: URL
 * is used rather than a blob: URL on purpose. If someone opens the image in a new tab, a data:
 * URL gets an origin of its own, whereas a blob: URL would run inside this site's origin.
 */
export function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ensureXmlns(svg))}`;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The browser could not render this SVG."));
    image.src = src;
  });
}

/** Largest canvas the common browsers accept. */
export const MAX_CANVAS_SIDE = 16384;
export const MAX_CANVAS_AREA = 16384 * 16384;

type Prepared = { svg: string; width: number; height: number };

/**
 * Gives the root element explicit pixel dimensions. Without them browsers disagree about the
 * size of the image (and Firefox refuses to draw it to a canvas at all).
 */
function prepare(svg: string): Prepared {
  const parsed = parseSvg(ensureXmlns(svg));
  if (!parsed.ok) throw new Error(parsed.message);
  const { width, height } = readDimensions(parsed.root);
  parsed.root.setAttribute("width", num(width));
  parsed.root.setAttribute("height", num(height));
  return { svg: serializeSvg(parsed.doc), width, height };
}

export type RasterOptions = {
  width: number;
  height: number;
  /** CSS colour painted behind the image, or null for transparency. */
  background: string | null;
  /** "fill" stretches to the box, "contain" centres the image inside it. */
  fit?: "fill" | "contain";
};

export async function rasterize(svg: string, options: RasterOptions): Promise<HTMLCanvasElement> {
  const width = Math.round(options.width);
  const height = Math.round(options.height);
  if (!(width >= 1 && height >= 1)) throw new Error("The output size must be at least 1 × 1 pixel.");
  if (width > MAX_CANVAS_SIDE || height > MAX_CANVAS_SIDE || width * height > MAX_CANVAS_AREA) {
    throw new Error(`That is larger than a browser canvas allows (${MAX_CANVAS_SIDE.toLocaleString("en")} pixels per side).`);
  }
  const prepared = prepare(svg);
  const image = await loadImage(svgDataUri(prepared.svg));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser could not create a canvas of that size.");
  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, width, height);
  }
  let dw = width;
  let dh = height;
  if (options.fit === "contain") {
    const scale = Math.min(width / prepared.width, height / prepared.height);
    dw = prepared.width * scale;
    dh = prepared.height * scale;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (width - dw) / 2, (height - dh) / 2, dw, dh);
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("The browser could not encode the image."));
        else if (blob.type !== type) reject(new Error(`This browser cannot save ${type.replace("image/", "").toUpperCase()} files.`));
        else resolve(blob);
      },
      type,
      quality,
    );
  });
}

// ---------------------------------------------------------------------------------------------
// Pixel difference

export type Diff = {
  /** Share of pixels whose colour moved noticeably, from 0 to 1. */
  changed: number;
  /** Largest change in any channel of any pixel, from 0 to 255. */
  maxDelta: number;
  /** The two images no longer have the same proportions. */
  ratioChanged: boolean;
  /** "same": no visible change. "minor": a trace along edges. "different": worth a look. */
  verdict: "same" | "minor" | "different";
  /** PNG of the changed pixels in magenta over a faint copy of the original. */
  image: string;
  width: number;
  height: number;
};

const DIFF_SIDE = 320;
/** A channel has to move this far (out of 255) for a pixel to count as changed. */
const DIFF_THRESHOLD = 48;

async function renderForDiff(svg: string, width: number, height: number): Promise<{ data: Uint8ClampedArray; ratio: number }> {
  const prepared = prepare(svg);
  const image = await loadImage(svgDataUri(prepared.svg));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is unavailable.");
  ctx.drawImage(image, 0, 0, width, height);
  return { data: ctx.getImageData(0, 0, width, height).data, ratio: prepared.width / prepared.height };
}

/**
 * Renders both versions at the same size and compares them pixel by pixel. Colours are
 * compared after multiplying by alpha, so invisible pixels never count as a difference.
 */
export async function compareSvgs(before: string, after: string): Promise<Diff> {
  const reference = prepare(before);
  const scale = DIFF_SIDE / Math.max(reference.width, reference.height);
  const width = Math.max(8, Math.round(reference.width * scale));
  const height = Math.max(8, Math.round(reference.height * scale));
  const [a, b] = await Promise.all([renderForDiff(before, width, height), renderForDiff(after, width, height)]);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const out = ctx.createImageData(width, height);
  let changedPixels = 0;
  let maxDelta = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const aa = a.data[i + 3];
    const ba = b.data[i + 3];
    let delta = Math.abs(aa - ba);
    for (let c = 0; c < 3; c++) {
      const d = Math.abs((a.data[i + c] * aa - b.data[i + c] * ba) / 255);
      if (d > delta) delta = d;
    }
    if (delta > maxDelta) maxDelta = delta;
    if (delta > DIFF_THRESHOLD) {
      changedPixels += 1;
      out.data[i] = 255;
      out.data[i + 1] = 0;
      out.data[i + 2] = 200;
      out.data[i + 3] = 255;
    } else {
      // A faint grey ghost of the original gives the changed pixels some context.
      const grey = 0.299 * a.data[i] + 0.587 * a.data[i + 1] + 0.114 * a.data[i + 2];
      out.data[i] = out.data[i + 1] = out.data[i + 2] = 128 + (grey - 128) * 0.25;
      out.data[i + 3] = aa * 0.3;
    }
  }
  ctx.putImageData(out, 0, 0);

  const changed = changedPixels / (width * height);
  const ratioChanged = Math.abs(a.ratio - b.ratio) / a.ratio > 0.01;
  const verdict = ratioChanged || changed >= 0.005 ? "different" : changed >= 0.0005 ? "minor" : "same";
  return { changed, maxDelta: Math.round(maxDelta), ratioChanged, verdict, image: canvas.toDataURL("image/png"), width, height };
}

// ---------------------------------------------------------------------------------------------
// Content bounds

async function scanBounds(svg: string, area: ViewBox, side: number): Promise<{ box: ViewBox; step: number } | null> {
  const parsed = parseSvg(ensureXmlns(svg));
  if (!parsed.ok) throw new Error(parsed.message);
  const scale = side / Math.max(area.width, area.height);
  const width = Math.max(1, Math.ceil(area.width * scale));
  const height = Math.max(1, Math.ceil(area.height * scale));
  // The scanned area is widened to whole pixels so that one pixel is exactly `1 / scale` units.
  const scanned = { x: area.x, y: area.y, width: width / scale, height: height / scale };
  parsed.root.setAttribute("viewBox", `${scanned.x} ${scanned.y} ${scanned.width} ${scanned.height}`);
  parsed.root.setAttribute("width", String(width));
  parsed.root.setAttribute("height", String(height));
  parsed.root.setAttribute("preserveAspectRatio", "none");
  parsed.root.removeAttribute("x");
  parsed.root.removeAttribute("y");
  const image = await loadImage(svgDataUri(serializeSvg(parsed.doc)));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is unavailable.");
  ctx.drawImage(image, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 4) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const step = 1 / scale;
  return {
    step,
    box: { x: scanned.x + minX * step, y: scanned.y + minY * step, width: (maxX - minX + 1) * step, height: (maxY - minY + 1) * step },
  };
}

/**
 * Finds the box that encloses everything the SVG actually paints, strokes and filters included,
 * in the coordinates of its viewBox. It works by rendering the image and looking for pixels
 * that are not transparent, so the untrusted markup never has to be attached to the page.
 * Content up to one viewBox-width outside the current viewBox is found too.
 */
export async function contentBounds(svg: string): Promise<ViewBox> {
  const parsed = parseSvg(ensureXmlns(svg));
  if (!parsed.ok) throw new Error(parsed.message);
  const { box } = readDimensions(parsed.root);
  const wide = { x: box.x - box.width, y: box.y - box.height, width: box.width * 3, height: box.height * 3 };
  const coarse = await scanBounds(svg, wide, 900);
  if (!coarse) throw new Error("Nothing visible was found in this SVG.");
  // Second pass over just the found area, for a much finer measurement.
  const margin = coarse.step * 2;
  const near = {
    x: coarse.box.x - margin,
    y: coarse.box.y - margin,
    width: coarse.box.width + margin * 2,
    height: coarse.box.height + margin * 2,
  };
  const fine = (await scanBounds(svg, near, 1400)) ?? coarse;
  // Snap outwards to a tidy number that is finer than one scanned pixel.
  const decimals = Math.min(6, Math.max(0, Math.ceil(-Math.log10(fine.step))));
  const unit = 10 ** -decimals;
  const x0 = Math.floor(fine.box.x / unit + 1e-6) * unit;
  const y0 = Math.floor(fine.box.y / unit + 1e-6) * unit;
  const x1 = Math.ceil((fine.box.x + fine.box.width) / unit - 1e-6) * unit;
  const y1 = Math.ceil((fine.box.y + fine.box.height) / unit - 1e-6) * unit;
  return { x: Number(x0.toFixed(decimals)), y: Number(y0.toFixed(decimals)), width: Number((x1 - x0).toFixed(decimals)), height: Number((y1 - y0).toFixed(decimals)) };
}
