"use client";
import { useEffect, useMemo, useState } from "react";
import { difference } from "@/components/parts/use-difference";
import { inBackground } from "@/lib/svg/background";
import { PLUGIN_BY_ID, type Settings } from "@/lib/svg/plugins";
import { looksSame, verdictOf } from "@/lib/svg/raster";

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
        stops[stop] = { bytes: outcome.after.raw, changed: diff ? !looksSame(diff) : undefined };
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
      if (!diff || !looksSame(diff)) {
        same = false;
        break;
      }
    }
    if (same) return precision;
  }
  return null;
}

export type Cause = { precision: number } | { step: string };

/**
 * What makes the result of a file look different: too few decimals, or a step that did something to it. Null when
 * nothing of that does it alone, undefined when the search was called off. `tell` hears what is being tried.
 */
export async function findCause(source: string, settings: Settings, steps: readonly string[], wanted: () => boolean, tell: (tried: Cause) => void): Promise<Cause | null | undefined> {
  const alike = async (changed: Settings): Promise<boolean | undefined> => {
    const outcome = await inBackground(source, changed, wanted);
    if (!wanted()) return undefined;
    const diff = outcome?.status === "ok" ? await difference(source, outcome.output) : null;
    return wanted() ? Boolean(diff && verdictOf(diff) !== "different") : undefined;
  };
  tell({ precision: FINEST });
  const fine = settings.precision < FINEST ? await alike({ ...settings, precision: FINEST }) : false;
  if (fine === undefined) return undefined;
  if (fine) {
    for (let precision = settings.precision + 1; precision < FINEST; precision += 1) {
      tell({ precision });
      const enough = await alike({ ...settings, precision });
      if (enough === undefined) return undefined;
      if (enough) return { precision };
    }
    return { precision: FINEST };
  }
  // Those that rebuild the drawing are the likely ones.
  const daring = (id: string) => (PLUGIN_BY_ID.get(id)?.group === "aggressive" ? 0 : 1);
  for (const step of steps.filter((id) => settings.plugins[id]).sort((a, b) => daring(a) - daring(b))) {
    tell({ step });
    const without = await alike({ ...settings, plugins: { ...settings.plugins, [step]: false } });
    if (without === undefined) return undefined;
    if (without) return { step };
  }
  return null;
}
