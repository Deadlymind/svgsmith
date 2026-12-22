// Runs while the site is built: everything the home page shows first is a real result.
import { readFileSync } from "node:fs";
import path from "node:path";
import { optimize } from "svgo/browser";
import { bytesOf, run, type Step } from "@/lib/svg/optimize";
import { DEFAULT_SETTINGS } from "@/lib/svg/plugins";

export type Rhinoceros = {
  source: string;
  weight: number;
  /** The result for 0, 1, 2 … 6 decimals. */
  cuts: string[];
};

export const FINEST = 6;
export const START = 2;

const read = (name: string) => readFileSync(path.join(process.cwd(), "public", "samples", name), "utf8");
const settings = (precision: number) => ({ ...DEFAULT_SETTINGS, precision });

export function rhinoceros(): Rhinoceros {
  const source = read("rhinoceros.svg");
  return { source, weight: bytesOf(source), cuts: Array.from({ length: FINEST + 1 }, (_, precision) => run(optimize, source, settings(precision)).output) };
}

export type Taken = { steps: Step[]; before: number; after: number };

export function whatEachStepTook(): Taken {
  const source = read("rhinoceros.svg");
  const { output, steps } = run(optimize, source, settings(START));
  return { steps, before: bytesOf(source), after: bytesOf(output) };
}
