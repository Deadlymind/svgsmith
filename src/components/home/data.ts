// Runs while the site is built: everything the home page shows first is a real result.
import { readFileSync } from "node:fs";
import path from "node:path";
import { optimize } from "svgo/browser";
import { SMITHY } from "@/lib/svg/icon-set";
import { bytesOf, run, type Step } from "@/lib/svg/optimize";
import { DEFAULT_SETTINGS } from "@/lib/svg/plugins";
import { checkSet, type Finding, matchFile } from "@/lib/svg/set";
import { toSprite } from "@/lib/svg/sprite";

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

const paint = "#10302c";

export type SmithyIcon = { name: string; svg: string };
export type SmithySet = {
  /** As they came, then in line with each other and optimised. */
  before: SmithyIcon[];
  after: SmithyIcon[];
  findings: Finding[];
  files: number;
  sprite: string;
};

export function smithy(): SmithySet {
  const files = SMITHY.map(({ name, svg }) => ({ id: name, name, svg }));
  const report = checkSet(files);
  if (!report) throw new Error("The set could not be compared.");
  const after = files.map(({ name, svg }) => {
    const traits = report.findings.filter(({ id }) => id === name).map(({ trait }) => trait);
    return { name, svg: run(optimize, traits.length ? matchFile(svg, report.common, traits) : svg, settings(START)).output };
  });
  return {
    before: files.map(({ name, svg }) => ({ name, svg })),
    after,
    findings: report.findings,
    files: after.reduce((sum, { svg }) => sum + bytesOf(svg), 0),
    sprite: toSprite(after, { prefix: "", currentColor: false }).svg,
  };
}

/** The same icons in ink, for files that cannot ask a page for its colour. */
export const inked = (icons: SmithyIcon[]): SmithyIcon[] => icons.map(({ name, svg }) => ({ name, svg: svg.replaceAll("currentColor", paint) }));
