"use client";
import { useEffect, useState } from "react";
import { compareSvgs, type Diff } from "@/lib/svg/raster";

type Entry = { before: string; after: string; diff: Promise<Diff | null>; pixels: number };
const known: Entry[] = [];
/** One entry holds a picture of 960 pixels or more: too many of them would fill the memory of a phone. */
const room = 10;
const mostPixels = 12_000_000;

/** Null when the browser cannot draw one of the two. The last results are kept, since sliders go back and forth. */
export function difference(before: string, after: string): Promise<Diff | null> {
  const found = known.find((entry) => entry.after === after && entry.before === before);
  if (found) return found.diff;
  const diff = compareSvgs(before, after).catch(() => null);
  const entry: Entry = { before, after, diff, pixels: 0 };
  known.unshift(entry);
  known.length = Math.min(known.length, room);
  void diff.then((made) => {
    entry.pixels = made ? made.marks.width * made.marks.height : 0;
    let sum = 0;
    const full = known.findIndex(({ pixels }, index) => (sum += pixels) > mostPixels && index > 0);
    if (full > 0) known.length = full;
  });
  return diff;
}

export type Compared = {
  /** Undefined while the two are still being compared. */
  diff: Diff | null | undefined;
  /** The last finished comparison, to keep something on screen in the meantime. */
  last: Diff | null;
};

export function useDifference(before: string | null, after: string | null, wait = 120): Compared {
  const [entry, setEntry] = useState<{ before: string; after: string; diff: Diff | null } | null>(null);
  // Nothing to compare: whatever comes next has nothing to do with the last pair.
  if (before === null && entry) setEntry(null);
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
