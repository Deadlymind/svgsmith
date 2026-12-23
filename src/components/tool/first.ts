// Runs while the site is built: the drawing the tool opens with is optimised before anybody asks.
import { readFileSync } from "node:fs";
import path from "node:path";
import { optimize } from "svgo/browser";
import type { Result } from "@/lib/svg/engine";
import { readDrawing } from "@/lib/svg/drawing";
import { bytesOf, run } from "@/lib/svg/optimize";
import { DEFAULT_SETTINGS } from "@/lib/svg/plugins";
import { EMPTY_REPORT } from "@/lib/svg/sanitize";
import { measure } from "@/lib/svg/weigh";

export type First = {
  name: string;
  result: Omit<Result, "settings">;
  /** What it weighs at every stop of the ruler. */
  bytes: number[];
};

export async function firstDrawing(finest: number): Promise<First> {
  const source = readFileSync(path.join(process.cwd(), "public", "samples", "rhinoceros.svg"), "utf8");
  const drawing = readDrawing(source);
  if (!drawing) throw new Error("The first drawing cannot be read.");
  const made = run(optimize, source, DEFAULT_SETTINGS);
  const { size, box } = drawing;
  return {
    name: "rhinoceros.svg",
    result: {
      ...made,
      status: "ok",
      source,
      removed: EMPTY_REPORT,
      before: await measure(source),
      after: await measure(made.output),
      dimensions: { ...size, viewBox: box, box, hasWidth: true, hasHeight: true },
    },
    bytes: Array.from({ length: finest + 1 }, (_, precision) => bytesOf(run(optimize, source, { ...DEFAULT_SETTINGS, precision }).output)),
  };
}
