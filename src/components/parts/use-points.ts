"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import type { History } from "@/kit";
import { type Drawing, readDrawing, shapeAt } from "@/lib/svg/drawing";
import { addAfter, type Grip, gripsOf, type Mark, marksOf, moveGrip, nearestGrip, removeGrip, sameGrip } from "@/lib/svg/grips";
import { finerBy } from "@/lib/svg/parse";

/** "new" is a step of its own in the history, "on" goes on with the last one, "nudge" joins a row of small steps. */
export type How = "new" | "on" | "nudge";

type Options = {
  /** The markup that is edited, and what the optimiser made of it. The points on show are those of the result. */
  source: string;
  output: string;
  /** Decimals worth writing for a point that was moved by hand. */
  digits: number;
  /** `over` is what a step that goes on has to find in its place. Somebody can take it back in the middle of a drag. */
  change: (source: string, how: How, over?: string) => void;
  /** Shows and finds only the points of this shape of the source. */
  only?: number | null;
  /** With more points than this none are shown until a shape is chosen. */
  most?: number;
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
  /** There are more points than can be shown at once. */
  crowded: boolean;
  find: (x: number, y: number, reach: number) => Grip | null;
  hold: (grip: Grip | null) => void;
  begin: (grip: Grip, x: number, y: number) => void;
  drag: (x: number, y: number, how?: { free?: boolean; straight?: boolean; digits?: number }) => void;
  end: () => void;
  nudge: (x: number, y: number) => void;
  /** Puts the held point exactly there. */
  place: (x: number, y: number) => void;
  remove: () => void;
  add: () => void;
  step: (by: number) => void;
};

const none: Mark[] = [];

/** The changes of a drawing that is nothing but a history of its markup. */
export const into =
  ({ set, amend }: History<string>): Options["change"] =>
  (next, how, over) =>
    how === "on" ? amend((now) => (now === over ? next : now)) : set(next, how === "nudge" ? how : undefined);

export function usePoints({ source, output, digits: usual, change, only = null, most = Number.POSITIVE_INFINITY }: Options): Points {
  const drawing = useMemo(() => readDrawing(source), [source]);
  const shown = useMemo(() => (output === source ? drawing : readDrawing(output)), [drawing, output, source]);
  // The topmost shapes come first, so that of two points in the same place the visible one is taken.
  const own = useMemo(() => (drawing ? gripsOf(drawing, only ?? undefined) : []), [drawing, only]);
  const all = useMemo(() => {
    if (only !== null) return drawing ? marksOf(drawing, only) : [];
    return shown ? marksOf(shown) : [];
  }, [drawing, shown, only]);
  const crowded = only === null && all.length > most;
  const marks = crowded ? none : all;
  const grips = useMemo(() => (shown && !crowded ? (only === null ? gripsOf(shown) : own) : []), [shown, only, own, crowded]);
  const [chosen, setChosen] = useState<Grip | null>(null);
  const [moving, setMoving] = useState(false);
  const run = useRef<{ drawing: Drawing; grip: Grip; dx: number; dy: number; wrote: string | null } | null>(null);

  const far = drawing ? Math.hypot(drawing.box.width, drawing.box.height) : 1;
  const finer = drawing ? finerBy(drawing.box.width, drawing.box.height) : 0;
  const digits = usual + finer;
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
    crowded,
    count: useMemo(() => ({ points: all.length, handles: all.reduce((sum, mark) => sum + mark.handles.length, 0) }), [all]),
    find: (x, y, reach) => (seen && Math.hypot(seen.x - x, seen.y - y) < reach ? seen : nearestGrip([...grips].reverse(), x, y, reach)),
    hold: (grip) => setChosen(grip && (only === null ? nearestOf(own, grip, far) : grip)),
    begin: (grip, x, y) => {
      const mine = only === null ? nearestOf(own, grip, far) : grip;
      if (!mine || !drawing) return;
      setChosen(mine);
      setMoving(true);
      run.current = { drawing, grip: mine, dx: mine.x - x, dy: mine.y - y, wrote: null };
    },
    drag: (x, y, { free = false, straight = false, digits: worth = digits } = {}) => {
      const now = run.current;
      if (!now) return;
      let [px, py] = [x + now.dx, y + now.dy];
      if (straight) {
        if (Math.abs(px - now.grip.x) > Math.abs(py - now.grip.y)) py = now.grip.y;
        else px = now.grip.x;
      }
      const next = moveGrip(now.drawing, now.grip, px, py, worth, free);
      // The rim of an ellipse goes along its axes only. A movement across them is no step yet.
      if (next === (now.wrote ?? now.drawing.markup.source)) return;
      if (now.wrote === null) change(next, "new");
      else change(next, "on", now.wrote);
      now.wrote = next;
    },
    end: () => {
      run.current = null;
      setMoving(false);
    },
    nudge: (x, y) => {
      if (drawing && held) change(moveGrip(drawing, held, held.x + x, held.y + y, Math.max(digits, 4 + finer)), "nudge");
    },
    place: (x, y) => {
      if (drawing && held) change(moveGrip(drawing, held, x, y, 4 + finer), "nudge");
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
