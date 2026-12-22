"use client";
import { useEffect, useMemo, useState } from "react";
import { difference } from "@/components/parts/use-difference";
import { inBackground } from "@/lib/svg/background";
import type { Settings } from "@/lib/svg/plugins";

/** The finest number of decimals that can be set. */
export const FINEST = 8;
/** What a file weighs with so many decimals, and whether a pixel of it changes there. */
export type Stop = { bytes?: number; changed?: boolean };

/** Larger files are not weighed at every stop unasked: that would keep the computer busy for seconds. */
const small = 250_000;

type Found = { source: string; key: string; stops: Stop[] };
/** Everything but the precision, as text, so that moving the ruler itself starts nothing. */
const keyOf = (settings: Settings) => JSON.stringify({ ...settings, precision: undefined });

/**
 * Weighs the file at every stop of the ruler, one after the other once nothing else is going on. `known` are
 * the weights that came with the page for its first drawing.
 */
export function useStops(source: string | null, settings: Settings, on: boolean, known: { source: string; key: string; bytes: number[] } | null): Stop[] {
  const [found, setFound] = useState<Found | null>(null);
  const key = useMemo(() => keyOf(settings), [settings]);
  const start = settings.precision;
  const done = found?.source === source && found.key === key;
  useEffect(() => {
    if (!on || source === null || source.length > small || done) return;
    let live = true;
    const rest = JSON.parse(key) as Omit<Settings, "precision">;
    const timer = setTimeout(async () => {
      const stops: Stop[] = [];
      // From the stop in use outwards: those are the ones somebody looks at first.
      const order = Array.from({ length: FINEST + 1 }, (_, stop) => stop).sort((a, b) => Math.abs(a - start) - Math.abs(b - start) || b - a);
      for (const stop of order) {
        const outcome = await inBackground(source, { ...rest, precision: stop }, () => live);
        if (!live) return;
        if (outcome?.status !== "ok") continue;
        const diff = await difference(source, outcome.output);
        if (!live) return;
        stops[stop] = { bytes: outcome.after.raw, changed: diff ? diff.changed > 0 : undefined };
        setFound({ source, key, stops: [...stops] });
        await new Promise((next) => setTimeout(next, 30));
      }
    }, 900);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // The first stop only decides about the order. A finished file is not weighed again because it moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, source, key]);
  if (done) return found.stops;
  return known?.source === source && known.key === key ? known.bytes.map((bytes) => ({ bytes })) : [];
}

export const stopsKey = keyOf;

/**
 * The fewest decimals at which no pixel of any of these files changes, tried from the coarsest upwards. Null
 * when it was called off or when even the finest one changes something.
 */
export async function findLightest(sources: readonly string[], settings: Settings, wanted: () => boolean, tell: (precision: number) => void): Promise<number | null> {
  for (let precision = 0; precision <= FINEST; precision += 1) {
    tell(precision);
    let same = true;
    for (const source of sources) {
      const outcome = await inBackground(source, { ...settings, precision }, wanted);
      if (!wanted()) return null;
      if (outcome?.status !== "ok") continue;
      const diff = await difference(source, outcome.output);
      if (!wanted()) return null;
      if (!diff || diff.changed > 0 || diff.ratioChanged) {
        same = false;
        break;
      }
    }
    if (same) return precision;
  }
  return null;
}
