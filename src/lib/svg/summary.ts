import { locale, plural, t } from "@/i18n";
import { percentSaved } from "../format";
import type { Outcome } from "./optimize";
import { describeReport, type SanitizeReport } from "./sanitize";

export function localizedReport(report: SanitizeReport): string {
  const parts: string[] = [];
  if (report.scripts) parts.push(plural(report.scripts, "{count} script or embedded document", "{count} scripts or embedded documents"));
  if (report.handlers) parts.push(plural(report.handlers, "{count} event handler", "{count} event handlers"));
  if (report.external) parts.push(plural(report.external, "{count} external reference", "{count} external references"));
  return parts.join(({ ar: "، ", ur: "، ", ja: "、", zh: "、" } as Record<string, string>)[locale()] ?? ", ");
}

type Row = {
  name: string;
  result: Extract<Outcome, { status: "ok" }>;
  verdict: "yes" | "no" | "not checked";
};

const headings = [
  "file", "original bytes", "optimised bytes", "saved %", "original gzip bytes",
  "optimised gzip bytes", "looks the same", "removed",
];

function csv(values: (number | string)[]) {
  return values.map((value) => typeof value === "string" && /[",\r\n]/.test(value)
    ? `"${value.replaceAll('"', '""')}"` : value).join(",");
}

/** Retain the stable machine-readable CSV. Add a localized copy for people reading the ZIP. */
export function savingsSummaries(ready: Row[], skipped: string[], totals: { before: number; after: number }) {
  function summary(localize: boolean) {
    const label = (key: string) => localize ? t(key) : key;
    const rows = [csv(headings.map(label))];
    for (const { name, result, verdict } of ready) {
      const { before, after, removed } = result;
      rows.push(csv([
        name, before.raw, after.raw, percentSaved(before.raw, after.raw), before.gzip, after.gzip,
        label(verdict), localize ? localizedReport(removed) : describeReport(removed),
      ]));
    }
    for (const name of skipped) rows.push(csv([name, "", "", "", "", "", "", label("skipped: could not be optimised")]));
    rows.push(csv([label("TOTAL"), totals.before, totals.after, percentSaved(totals.before, totals.after), "", "", "", ""]));
    return rows.join("\n") + "\n";
  }
  const files = [{ name: "savings-summary.csv", data: summary(false) }];
  if (locale() !== "en") files.push({ name: `savings-summary.${locale()}.csv`, data: "\uFEFF" + summary(true) });
  return files;
}
