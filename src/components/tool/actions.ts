"use client";
import { plural, t } from "@/i18n";
import { copy, save, toast } from "@/kit";
import { changeText, sizeText } from "@/lib/format";
import { inBackground } from "@/lib/svg/background";
import type { Outcome, Result } from "@/lib/svg/engine";
import { baseName, buildZip, uniqueNames } from "@/lib/svg/files";
import { savingsSummaries } from "@/lib/svg/summary";
import type { Results } from "./use-results";
import type { Desk, Item } from "./use-work";

export type Ready = { item: Item; result: Result };
/** "logo.svg" leaves as "logo.min.svg", so that it never takes the place of the original. */
export const nameOf = (item: Item): string => `${baseName(item.name)}.min.svg`;
export const isResult = (outcome: Outcome | null | undefined): outcome is Result => outcome?.status === "ok";

export type Actions = {
  /** What is on the bench, once all of it is finished. Files whose markup has a mistake are missing, and a message says so. */
  finished: () => Promise<Ready[]>;
  copySvg: () => Promise<void>;
  /** Saves the file on the bench, or all of them as a ZIP while the whole set is on it. */
  saveSvg: () => Promise<void>;
  saveAll: () => Promise<void>;
};

export function actionsOf(desk: Desk, results: Results, onError: () => void): Actions {
  const { items, settings } = desk.work;
  const outcomeOf = async (item: Item) => results.outcome(item) ?? (await inBackground(item.source, settings));
  const ready = async (item: Item): Promise<Result | null> => {
    const outcome = await outcomeOf(item);
    if (isResult(outcome)) return outcome;
    toast.error(t("Fix the markup in the code view first. Exports are made from the optimised result."), { id: "broken", action: { label: t("Show the code"), onClick: onError } });
    return null;
  };
  const allOf = async () => {
    const entries = await Promise.all(items.map(async (item) => ({ item, outcome: await outcomeOf(item) })));
    return { entries, good: entries.flatMap(({ item, outcome }): Ready[] => (isResult(outcome) ? [{ item, result: outcome }] : [])) };
  };
  const saveAll = async () => {
    const { entries, good } = await allOf();
    if (!good.length) {
      toast.error(t("There is nothing to download yet."));
      return;
    }
    try {
      const names = uniqueNames(good.map(({ item }) => `${baseName(item.name)}.svg`));
      const verdict = { same: "yes", traces: "yes", different: "no", unknown: "not checked" } as const;
      const rows = entries.map(({ item, outcome }) => ({ name: item.name, result: isResult(outcome) ? outcome : null, verdict: verdict[results.verdict(item)] }));
      const zip = await buildZip([...good.map(({ result }, index) => ({ name: names[index], data: result.output })), ...savingsSummaries(rows)]);
      save(zip, "svgsmith.zip", { quiet: true });
      const [before, after] = [good.reduce((sum, { result }) => sum + result.before.raw, 0), good.reduce((sum, { result }) => sum + result.after.raw, 0)];
      const missing = entries.length - good.length;
      const words = [t("{percent} overall. A savings summary is inside the ZIP.", { percent: changeText(before, after) })];
      if (missing) words.push(plural(missing, "{count} file could not be optimised", "{count} files could not be optimised"));
      toast[missing ? "error" : "success"](plural(good.length, "{count} file zipped: {before} → {after}", "{count} files zipped: {before} → {after}", { before: sizeText(before), after: sizeText(after) }), { id: "saved", description: words.join(" ") });
    } catch {
      toast.error(t("The ZIP could not be created."));
    }
  };
  return {
    finished: async () => {
      if (desk.item) {
        const result = await ready(desk.item);
        return result ? [{ item: desk.item, result }] : [];
      }
      const { good } = await allOf();
      const missing = items.length - good.length;
      if (missing) toast.error(plural(missing, "{count} file could not be optimised", "{count} files could not be optimised"));
      return good;
    },
    copySvg: async () => {
      const result = desk.item && (await ready(desk.item));
      if (result) await copy(result.output, t("Optimised SVG copied"));
    },
    saveSvg: async () => {
      if (!desk.item) return saveAll();
      const result = await ready(desk.item);
      if (result) save(new Blob([result.output], { type: "image/svg+xml" }), nameOf(desk.item));
    },
    saveAll,
  };
}
