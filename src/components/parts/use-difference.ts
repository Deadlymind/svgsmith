"use client";
import { useEffect, useState } from "react";
import { compareSvgs, type Diff } from "@/lib/svg/raster";

type Entry = { before: string; after: string; diff: Diff | null };
const known: Entry[] = [];
const room = 24;

/** Null when the browser cannot draw one of the two. The last results are kept, since sliders go back and forth. */
export async function difference(before: string, after: string): Promise<Diff | null> {
  const found = known.find((entry) => entry.after === after && entry.before === before);
  if (found) return found.diff;
  const diff = await compareSvgs(before, after).catch(() => null);
  known.unshift({ before, after, diff });
  known.length = Math.min(known.length, room);
  return diff;
}

export type Compared = {
  /** Undefined while the two are still being compared. */
  diff: Diff | null | undefined;
  /** The last finished comparison, to keep something on screen in the meantime. */
  last: Diff | null;
};

export function useDifference(before: string | null, after: string | null, wait = 120): Compared {
  const [entry, setEntry] = useState<Entry | null>(null);
  useEffect(() => {
    if (before === null || after === null) return;
    let live = true;
    const timer = setTimeout(async () => {
      const diff = await difference(before, after);
      if (live) setEntry({ before, after, diff });
    }, wait);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [before, after, wait]);
  return { diff: entry && entry.before === before && entry.after === after ? entry.diff : undefined, last: entry?.diff ?? null };
}
