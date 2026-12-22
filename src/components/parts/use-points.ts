"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import { type Drawing, readDrawing, shapeAt } from "@/lib/svg/drawing";
import { addAfter, type Grip, gripsOf, type Mark, marksOf, moveGrip, nearestGrip, removeGrip, sameGrip } from "@/lib/svg/grips";

/** "new" is a step of its own in the history, "on" goes on with the last one, "nudge" joins a row of small steps. */
export type How = "new" | "on" | "nudge";

type Options = {
  /** The markup that is edited, and what the optimiser made of it. The points on show are those of the result. */
  source: string;
  output: string;
  /** Decimals worth writing for a point that was moved by hand. */
  digits: number;
  change: (source: string, how: How) => void;
  /** Shows and finds only the points of this shape of the source. */
  only?: number | null;
};

export type Points = {
  drawing: Drawing | null;
  shown: Drawing | null;
  marks: Mark[];
  /** The point that is held, where the source has it. */
  held: Grip | null;
  /** The same point as it is on show, and the element it belongs to there. */
  seen: Grip | null;
  moving: boolean;
  count: { points: number; handles: number };
  find: (x: number, y: number, reach: number) => Grip | null;
  hold: (grip: Grip | null) => void;
  begin: (grip: Grip, x: number, y: number) => void;
  drag: (x: number, y: number, how?: { free?: boolean; straight?: boolean }) => void;
  end: () => void;
  nudge: (x: number, y: number) => void;
  remove: () => void;
  add: () => void;
  step: (by: number) => void;
};

export function usePoints({ source, output, digits, change, only = null }: Options): Points {
  const drawing = useMemo(() => readDrawing(source), [source]);
  const shown = useMemo(() => (output === source ? drawing : readDrawing(output)), [drawing, output, source]);
  // The topmost shapes come first, so that of two points in the same place the visible one is taken.
  const own = useMemo(() => (drawing ? gripsOf(drawing, only ?? undefined) : []), [drawing, only]);
  const grips = useMemo(() => (shown ? (only === null ? gripsOf(shown) : own) : []), [shown, only, own]);
  const marks = useMemo(() => {
    if (only !== null) return drawing ? marksOf(drawing, only) : [];
    return shown ? marksOf(shown) : [];
  }, [drawing, shown, only]);
  const [chosen, setChosen] = useState<Grip | null>(null);
  const [moving, setMoving] = useState(false);
  const run = useRef<{ drawing: Drawing; grip: Grip; dx: number; dy: number; moved: boolean } | null>(null);

  const far = drawing ? Math.hypot(drawing.box.width, drawing.box.height) : 1;
  const nearestOf = useCallback((list: readonly Grip[], grip: Grip, reach: number) => nearestGrip(list.filter((one) => one.part === grip.part).reverse(), grip.x, grip.y, reach), []);
  const held = useMemo(() => (chosen ? (own.find((grip) => sameGrip(grip, chosen)) ?? null) : null), [own, chosen]);
  const seen = useMemo(() => (held && !moving && only === null ? (nearestOf(grips, held, far * 0.06) ?? held) : held), [held, moving, only, grips, nearestOf, far]);

  return {
    drawing,
    shown,
    marks,
    held,
    seen,
    moving,
    count: useMemo(() => ({ points: marks.length, handles: marks.reduce((sum, mark) => sum + mark.handles.length, 0) }), [marks]),
    find: (x, y, reach) => (seen && Math.hypot(seen.x - x, seen.y - y) < reach ? seen : nearestGrip([...grips].reverse(), x, y, reach)),
    hold: (grip) => setChosen(grip && (only === null ? nearestOf(own, grip, far) : grip)),
    begin: (grip, x, y) => {
      const mine = only === null ? nearestOf(own, grip, far) : grip;
      if (!mine || !drawing) return;
      setChosen(mine);
      setMoving(true);
      run.current = { drawing, grip: mine, dx: mine.x - x, dy: mine.y - y, moved: false };
    },
    drag: (x, y, { free = false, straight = false } = {}) => {
      const now = run.current;
      if (!now) return;
      let [px, py] = [x + now.dx, y + now.dy];
      if (straight) {
        if (Math.abs(px - now.grip.x) > Math.abs(py - now.grip.y)) py = now.grip.y;
        else px = now.grip.x;
      }
      change(moveGrip(now.drawing, now.grip, px, py, digits, free), now.moved ? "on" : "new");
      now.moved = true;
    },
    end: () => {
      run.current = null;
      setMoving(false);
    },
    nudge: (x, y) => {
      if (drawing && held) change(moveGrip(drawing, held, held.x + x, held.y + y, digits), "nudge");
    },
    remove: () => {
      if (!drawing || !held) return;
      const { source: next, whole } = removeGrip(drawing, held, digits);
      const before = held.part === "node" && held.ref.node > 0 ? { ...held, ref: { ...held.ref, node: held.ref.node - 1 } } : { ...held, part: "node" as const };
      setChosen(whole ? null : before);
      change(next, "new");
    },
    add: () => {
      if (!drawing || !held || !shapeAt(drawing, held.shape)) return;
      setChosen({ ...held, part: "node", ref: { ...held.ref, node: held.ref.node + 1 } });
      change(addAfter(drawing, held, digits), "new");
    },
    step: (by) => {
      if (!own.length) return;
      const at = held ? own.findIndex((grip) => sameGrip(grip, held)) : by > 0 ? -1 : own.length;
      setChosen(own[(at + by + own.length) % own.length]);
    },
  };
}
