"use client";
import { useEffect, useRef } from "react";
import type { Diff } from "@/lib/svg/raster";

/** The pixels that changed, laid over the drawing. */
export function Changed({ diff }: { diff: Diff | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    target.width = diff?.marks.width ?? 1;
    target.height = diff?.marks.height ?? 1;
    if (diff) target.getContext("2d")?.putImageData(diff.marks, 0, 0);
  }, [diff]);
  return <canvas ref={canvas} className="changed" width={1} height={1} aria-hidden="true" />;
}
