import { locale } from "@/i18n";

/** The digits stay those of the code, whatever the language does with commas and points. */
const format = (value: number, options: Intl.NumberFormatOptions = {}): string => new Intl.NumberFormat(locale(), { numberingSystem: "latn", ...options }).format(value);

export const amount = (value: number, digits = 0): string => format(value, { maximumFractionDigits: digits });

/** In steps of a thousand, like the message that appears after saving a file. */
export function sizeText(bytes: number): string {
  const units = ["B", "KB", "MB", "GB"];
  const step = Math.min(units.length - 1, bytes < 1000 ? 0 : Math.floor(Math.log10(bytes) / 3));
  const value = bytes / 1000 ** step;
  return `${amount(value, step && value < 10 ? 1 : 0)} ${units[step]}`;
}

/** A few names, so that a message about two hundred files stays readable. */
export const someNames = (names: readonly string[]): string => `${names.slice(0, 3).join(", ")}${names.length > 3 ? " …" : ""}`;

/** What became of the weight: −67%. As long as something is left it never says a hundred. */
export function changeText(before: number, after: number): string {
  const exact = before > 0 ? after / before - 1 : 0;
  const share = after > 0 ? Math.max(exact, -0.999) : exact;
  const near = Math.abs(share) < 0.1 || Math.abs(share) > 0.99;
  return format(share, { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: near ? 1 : 0 }).replace("-", "−");
}

/** The same as a plain number for tables, with one decimal. Negative when the file grew. */
export const percentSaved = (before: number, after: number): number => (before > 0 ? Math.round((1 - after / before) * 1000) / 10 : 0);
