import { locale, plural, t } from "@/i18n";
import { percentSaved } from "../format";
import type { Result } from "./engine";
import type { Kind, Taken } from "./optimize";
import { describeReport, type SanitizeReport } from "./sanitize";

const listed = (parts: string[]): string => parts.join(({ ar: "، ", ur: "، ", ja: "、", zh: "、" } as Record<string, string>)[locale()] ?? ", ");

const COUNTED: Record<Kind, (count: number) => string> = {
  symbol: (count) => plural(count, "{count} symbol", "{count} symbols"),
  shape: (count) => plural(count, "{count} hidden shape", "{count} hidden shapes"),
  speck: (count) => plural(count, "{count} shape lost to rounding", "{count} shapes lost to rounding"),
  text: (count) => plural(count, "{count} text", "{count} texts"),
  image: (count) => plural(count, "{count} picture", "{count} pictures"),
  link: (count) => plural(count, "{count} link", "{count} links"),
  title: (count) => plural(count, "{count} title", "{count} titles"),
};
const kinds = Object.keys(COUNTED) as Kind[];

/** Whole elements that the steps took out, in the language of the page. Empty when there were none. */
export const localizedTaken = (taken: Taken): string => listed(kinds.flatMap((kind) => (taken[kind] ? [COUNTED[kind](taken[kind])] : [])));
/** The same in English, whatever the language of the page. */
const describeTaken = (taken: Taken): string[] =>
  kinds.flatMap((kind) => {
    const count = taken[kind];
    const many = count === 1 ? "" : "s";
    return count ? [`${count} ${kind === "shape" ? `hidden shape${many}` : kind === "speck" ? `shape${many} lost to rounding` : `${kind === "image" ? "picture" : kind}${many}`}`] : [];
  });

/** What was stripped, in the language of the page. */
export function localizedReport(report: SanitizeReport): string {
  const parts: string[] = [];
  if (report.scripts) parts.push(plural(report.scripts, "{count} script or embedded document", "{count} scripts or embedded documents"));
  if (report.handlers) parts.push(plural(report.handlers, "{count} event handler", "{count} event handlers"));
  if (report.external) parts.push(plural(report.external, "{count} external reference", "{count} external references"));
  return listed(parts);
}

export type Row = {
  name: string;
  /** Null when the file could not be optimised. */
  result: Pick<Result, "before" | "after" | "removed" | "taken"> | null;
  verdict: "yes" | "no" | "not checked";
};

const headings = ["file", "original bytes", "optimised bytes", "saved %", "original gzip bytes", "optimised gzip bytes", "looks the same", "removed"];

/** A file may be called "=1+1.svg". Spreadsheets would take that for a formula. */
const cell = (value: number | string): number | string => {
  if (typeof value === "number") return value;
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const line = (values: (number | string)[]) => values.map(cell).join(",");

/** The table in the ZIP: always one in English that programs can rely on, and one in the language of the page. */
export function savingsSummaries(rows: Row[]): { name: string; data: string }[] {
  const summary = (localize: boolean) => {
    const label = (key: string) => (localize ? t(key) : key);
    const lines = [line(headings.map(label))];
    const total = { before: 0, after: 0 };
    for (const { name, result, verdict } of rows) {
      if (!result) {
        lines.push(line([name, "", "", "", "", "", "", label("skipped: could not be optimised")]));
        continue;
      }
      const { before, after, removed, taken } = result;
      const out = localize ? listed([localizedReport(removed), localizedTaken(taken)].filter(Boolean)) : [describeReport(removed), ...describeTaken(taken)].filter(Boolean).join(", ");
      total.before += before.raw;
      total.after += after.raw;
      lines.push(line([name, before.raw, after.raw, percentSaved(before.raw, after.raw), before.gzip, after.gzip, label(verdict), out]));
    }
    lines.push(line([label("TOTAL"), total.before, total.after, percentSaved(total.before, total.after), "", "", "", ""]));
    return `${lines.join("\n")}\n`;
  };
  const files = [{ name: "savings-summary.csv", data: summary(false) }];
  if (locale() !== "en") files.push({ name: `savings-summary.${locale()}.csv`, data: `\uFEFF${summary(true)}` });
  return files;
}
