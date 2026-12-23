import { ensureXmlns } from "./parse";

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/**
 * Percent-encodes only what a data: URI needs. The result is far shorter than base64 and
 * compresses better. Double quotes become single quotes when that is safe, so the URI can sit
 * inside url("…") or src="…" without escaping.
 */
export function toUrlEncoded(svg: string): string {
  // Inside <text> the space between two tags is a space between two words. Here and there even every single blank shows.
  const hasText = /<(?:\w+:)?text[\s>]/i.test(svg);
  const exact = /xml:space\s*=\s*["']preserve|white-space|<foreignObject/i.test(svg);
  let text = (exact ? svg : (hasText ? svg : svg.replace(/>\s+</g, "><")).replace(/\s+/g, " ")).trim();
  // Quotes are swapped only when none of them is part of the visible text.
  if (!text.includes("'") && !/>[^<]*"[^<]*</.test(text)) text = text.replace(/"/g, "'");
  return encodeURIComponent(text)
    .replace(/%20/g, " ")
    .replace(/%3D/g, "=")
    .replace(/%3A/g, ":")
    .replace(/%2F/g, "/")
    .replace(/%2C/g, ",")
    .replace(/%3B/g, ";")
    .replace(/%27/g, "'")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");
}

export type DataUriEncoding = "url" | "base64";

export function dataUri(svg: string, encoding: DataUriEncoding): string {
  const standalone = ensureXmlns(svg);
  return encoding === "base64" ? `data:image/svg+xml;base64,${toBase64(standalone)}` : `data:image/svg+xml,${toUrlEncoded(standalone)}`;
}

export const cssBackground = (svg: string, encoding: DataUriEncoding): string => `background-image: url("${dataUri(svg, encoding)}");`;

export function imgTag(svg: string, encoding: DataUriEncoding, width: number, height: number): string {
  const round = (n: number) => String(Math.round(n * 100) / 100);
  return `<img src="${dataUri(svg, encoding)}" alt="" width="${round(width)}" height="${round(height)}">`;
}
