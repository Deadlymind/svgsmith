"use client";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { between, type Mark, MARKS_ACROSS, marksToPaths, startOf } from "@/lib/svg/grips";
import type { ViewBox } from "@/lib/svg/parse";
import "./marks.css";

const time = 190;
const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Lets points slide to a new place instead of jumping there. Turned off while somebody drags one. */
export function useGlide(marks: Mark[], on: boolean): Mark[] {
  const [shown, setShown] = useState(marks);
  const last = useRef(marks);
  useEffect(() => {
    if (last.current === marks) return;
    const from = on && !still() ? startOf(marks, last.current) : null;
    const begun = performance.now();
    let frame = 0;
    const draw = () => {
      const share = from ? Math.min(1, (performance.now() - begun) / time) : 1;
      const now = from && share < 1 ? between(from, marks, 1 - (1 - share) ** 3) : marks;
      last.current = now;
      setShown(now);
      if (share < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [marks, on]);
  return shown;
}

/** Points as squares, handles as discs on thin lines. The sizes are pixels of the screen at any zoom. */
export const Marks = memo(function Marks({ marks, box, quiet = false }: { marks: Mark[]; box: ViewBox; quiet?: boolean }) {
  const { points, tips, lines } = useMemo(() => marksToPaths(marks, box), [marks, box]);
  return (
    <svg className="marks" data-quiet={quiet || undefined} viewBox={`0 0 ${MARKS_ACROSS} ${(MARKS_ACROSS * box.height) / box.width}`} preserveAspectRatio="none" aria-hidden="true">
      <path className="marks-line" d={lines} />
      <path className="marks-tip under" d={tips} />
      <path className="marks-tip" d={tips} />
      <path className="marks-point under" d={points} />
      <path className="marks-point" d={points} />
    </svg>
  );
});
