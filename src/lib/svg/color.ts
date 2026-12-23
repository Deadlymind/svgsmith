const NOT_A_COLOR = /^(?:none|currentcolor|inherit|initial|unset|revert|transparent|context-fill|context-stroke)$|url\(|var\(/i;

const hex = (value: number) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0");
const HEX = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const RGB = /^rgba?\(\s*([\d.]+)(%?)[\s,]+([\d.]+)(%?)[\s,]+([\d.]+)(%?)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/i;

let probe: CanvasRenderingContext2D | null | undefined;

/** Reads the notations every file uses. */
function simple(raw: string): string | null {
  if (HEX.test(raw)) {
    const digits = raw.slice(1).toLowerCase();
    const full = digits.length < 6 ? [...digits].map((digit) => digit + digit).join("") : digits;
    return `#${full.length === 8 && full.endsWith("ff") ? full.slice(0, 6) : full}`;
  }
  const parts = RGB.exec(raw);
  if (!parts) return null;
  const channel = (value: string, percent: string) => hex(percent ? Number(value) * 2.55 : Number(value));
  const alpha = parts[7] === undefined ? 1 : Number(parts[7]) / (parts[8] ? 100 : 1);
  return `#${channel(parts[1], parts[2])}${channel(parts[3], parts[4])}${channel(parts[5], parts[6])}${alpha >= 1 ? "" : hex(alpha * 255)}`;
}

/**
 * Reduces a CSS colour to #rrggbb, or #rrggbbaa when it is translucent. Names, hsl() and the newer notations
 * are read by the browser's own parser. Null for everything that is not a colour of its own.
 */
export function normalizeColor(value: string): string | null {
  const raw = value.trim();
  if (raw === "" || NOT_A_COLOR.test(raw)) return null;
  const known = simple(raw);
  if (known || typeof document === "undefined") return known;
  if (probe === undefined) probe = document.createElement("canvas").getContext("2d");
  if (!probe) return null;
  // An invalid value leaves fillStyle untouched, so two different starting points expose it.
  probe.fillStyle = "#000000";
  probe.fillStyle = raw;
  const first = probe.fillStyle;
  probe.fillStyle = "#ffffff";
  probe.fillStyle = raw;
  return probe.fillStyle === first ? simple(first) : null;
}

/** Every fill and stroke with a colour of its own, in a style="…" or in a style sheet, takes that of the text. So does what currentColor would mean. */
export const cssToCurrent = (css: string): string =>
  css.replace(/(^|[;{]|\*\/)(\s*(fill|stroke|color)\s*:\s*)([^;}!]+)(!\s*important)?/gi, (whole, lead: string, property: string, name: string, value: string, important = "") => {
    const colour = normalizeColor(value.trim());
    if (!colour) return whole;
    // What let the ground shine through still does.
    const through = colour.length === 9 && name.toLowerCase() !== "color" ? `;${name}-opacity:${Number((Number.parseInt(colour.slice(7), 16) / 255).toFixed(2))}${important}` : "";
    return `${lead}${property}currentColor${important}${through}`;
  });
