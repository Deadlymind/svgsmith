// Runs while the site is built: the figures in the answers are measured, not remembered.
import { readFileSync } from "node:fs";
import path from "node:path";
import { optimize } from "svgo/browser";
import { SMITHY } from "@/lib/svg/icon-set";
import { bytesOf, measure, run } from "@/lib/svg/optimize";
import { DEFAULT_SETTINGS } from "@/lib/svg/plugins";
import { SAMPLES } from "@/lib/svg/samples";

export type Weighed = { label: string; before: number; after: number };

const read = (file: string) => readFileSync(path.join(process.cwd(), "public", file), "utf8");

/** All samples but the hostile one, heaviest first. */
export function weighSamples(): Weighed[] {
  return SAMPLES.filter(({ id }) => id !== "untrusted")
    .map(({ label, from }) => {
      const files = typeof from === "string" ? [read(from)] : SMITHY.map(({ svg }) => svg);
      const sum = (weigh: (svg: string) => number) => files.reduce((total, svg) => total + weigh(svg), 0);
      return { label, before: sum((svg) => measure(svg).raw), after: sum((svg) => bytesOf(run(optimize, svg, DEFAULT_SETTINGS).output)) };
    })
    .sort((a, b) => b.before - a.before);
}

/** The rhinoceros with enough decimals, and with none. */
export function roundings(): { precision: number; svg: string; bytes: number }[] {
  const source = read("/samples/rhinoceros.svg");
  return [2, 0].map((precision) => {
    const { output } = run(optimize, source, { ...DEFAULT_SETTINGS, precision });
    return { precision, svg: output, bytes: bytesOf(output) };
  });
}
