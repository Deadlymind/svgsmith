"use client";
import { useEffect, useMemo, useState } from "react";
import { boundsOf, readDrawing } from "@/lib/svg/drawing";
import type { ViewBox } from "@/lib/svg/parse";
import { contentBounds } from "@/lib/svg/raster";
import type { Item } from "./use-work";

/** Text, pictures and masks can only be measured by drawing them. This does so for the files that have some. */
export function useMeasured(items: readonly Item[]): ReadonlyMap<string, ViewBox> {
  const [known, setKnown] = useState<ReadonlyMap<string, ViewBox | null>>(new Map());
  useEffect(() => {
    const open = items.find(({ source }) => {
      if (known.has(source)) return false;
      const drawing = readDrawing(source);
      return drawing !== null && boundsOf(drawing) === null;
    });
    if (!open) return;
    let live = true;
    const timer = setTimeout(async () => {
      const box = await contentBounds(open.source).catch(() => null);
      if (live) setKnown((before) => new Map(before).set(open.source, box));
    }, 60);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [items, known]);
  return useMemo(
    () =>
      new Map(
        items.flatMap(({ id, source }) => {
          const box = known.get(source);
          return box ? [[id, box] as const] : [];
        }),
      ),
    [items, known],
  );
}
