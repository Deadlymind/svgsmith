"use client";
import { Check, CircleDashed, Columns2, Contrast, Diff as DiffIcon, Maximize, Minus, Plus, Spline, SquareSplitHorizontal, TriangleAlert } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { Changed } from "@/components/parts/changed";
import { Marks, useGlide } from "@/components/parts/marks";
import { Ruler } from "@/components/parts/ruler";
import type { Compared } from "@/components/parts/use-difference";
import type { Points } from "@/components/parts/use-points";
import { amount } from "@/lib/format";
import type { DrawnShape } from "@/lib/svg/drawing";
import { type Grip, type Mark, sameGrip } from "@/lib/svg/grips";
import type { ViewBox } from "@/lib/svg/parse";
import { outlineOf, shapeUnder } from "@/lib/svg/pick";
import { atRest, type Diff, svgDataUri, verdictOf } from "@/lib/svg/raster";
import { Canvas, type Backdrop, type Hand, type Place } from "./canvas";
import { Inspector } from "./inspector";
import { FINEST, type Stop } from "./use-stops";
import { digitsAt, gridStep, type Size, type View } from "./view";

export type Mode = "points" | "slider" | "side" | "diff";
export const MODES: { id: Mode; label: string; icon: typeof Columns2 }[] = [
  { id: "points", label: "Points", icon: Spline },
  { id: "slider", label: "Slider", icon: SquareSplitHorizontal },
  { id: "side", label: "Side by side", icon: Columns2 },
  { id: "diff", label: "Difference", icon: DiffIcon },
];
const BACKDROPS: { id: Backdrop; label: string }[] = [
  { id: "grid", label: "Grid background" },
  { id: "checker", label: "Checkerboard background" },
  { id: "light", label: "Light background" },
  { id: "dark", label: "Dark background" },
];

/** How close a pointer has to come, in pixels of the screen. */
const mouse = 11;
const finger = 26;
const noMarks: Mark[] = [];

type Props = {
  name: string;
  /** Both sides of the last result that worked. The second is empty until there is one. */
  source: string;
  output: string;
  size: Size;
  area: ViewBox;
  points: Points;
  shape: DrawnShape | null;
  onShape: (index: number | null) => void;
  onRemoveShape: () => void;
  mode: Mode;
  onMode: (mode: Mode) => void;
  view: View;
  onView: (change: (now: View) => View) => void;
  zoom: { in: () => void; out: () => void; fit: () => void; full: () => void };
  backdrop: Backdrop;
  onBackdrop: (backdrop: Backdrop) => void;
  compared: Compared;
  precision: number;
  onPrecision: (precision: number) => void;
  stops: readonly (Stop | undefined)[];
  notice: ReactNode;
  /** The drawing moves by itself. Its points and changed pixels belong to the drawing at rest. */
  animated: boolean;
  busy: boolean;
};

/** What the pixels say about the result, in words. A click shows them. */
export function Verdict({ diff, waiting, onShow }: { diff: Diff | null | undefined; waiting: boolean; onShow: () => void }) {
  if (diff === undefined) return <p className="verdict">{waiting ? t("Optimising…") : t("Comparing pixels…")}</p>;
  if (diff === null) return <p className="verdict">{t("This browser cannot draw the file, so its pixels were not compared.")}</p>;
  const verdict = verdictOf(diff);
  if (verdict === "blank") return <p className="verdict">{t("This file shows nothing by itself, so there are no pixels to compare.")}</p>;
  const percent = amount(Math.max(0.01, (diff.changed / diff.pixels) * 100), 2);
  const words =
    verdict === "same"
      ? diff.symbols
        ? plural(diff.symbols, "Pixel check: its symbol looks the same", "Pixel check: all {count} symbols look the same")
        : t("Pixel check: looks the same as the original")
      : verdict === "traces"
        ? t("Pixel check: only edge pixels differ ({percent}%)", { percent })
        : diff.ratioChanged
          ? t("The proportions changed.")
          : diff.symbols && !diff.changed
            ? t("A symbol of this file is missing in the result.")
            : t("Looks different: {percent}% of pixels changed.", { percent });
  return (
    <button type="button" className="verdict" data-verdict={verdict} onClick={onShow}>
      {verdict === "same" ? <Check size={17} aria-hidden="true" /> : verdict === "traces" ? <CircleDashed size={16} aria-hidden="true" /> : <TriangleAlert size={16} aria-hidden="true" />}
      <span>{words}</span>
    </button>
  );
}

/** How many points there are and what can be done with them. A narrow board has room for the number only. */
function PointsHint({ total, crowded, placed }: { total: number; crowded: boolean; placed: boolean }) {
  const count = { total: amount(total) };
  if (!total) return <p className="board-hint">{placed ? t("A style moves or sizes the shapes of this file. They can only be edited in the code.") : t("Nothing in this file has points: text, pictures and repeated symbols can only be edited in the code.")}</p>;
  if (crowded) return <p className="board-hint">{t("{total} points are too many to show at once. Click a shape to see its own.", count)}</p>;
  return (
    <>
      <p className="board-hint" data-long="">
        {plural(total, "{total} point. Drag it, or click the shape.", "{total} points. Drag one, or click a shape to see only its own.", count)}
      </p>
      <p className="board-brief">{plural(total, "{total} point", "{total} points", count)}</p>
    </>
  );
}

const Picture = ({ svg, name }: { svg: string; name: string }) => <img src={svgDataUri(svg)} alt={name} data-user-content="" decoding="sync" draggable={false} />;

/** The board with the drawing: its points to edit, or both versions to compare. */
export function Board(props: Props) {
  const { name, source, output, size, area, points, shape, onShape, onRemoveShape, mode, onMode, view, onView, zoom, backdrop, onBackdrop, compared, precision, onPrecision, stops, notice, animated, busy } = props;
  const before = useMemo(() => <Picture svg={source} name={t("{file} before", { file: name })} />, [source, name]);
  const made = output || source;
  const after = useMemo(() => <Picture svg={made} name={t("{file} optimised", { file: name })} />, [made, name]);
  const still = useMemo(() => (animated ? <Picture svg={atRest(made)} name={t("{file} optimised", { file: name })} /> : after), [animated, made, name, after]);
  const [cut, setCut] = useState(0.5);
  const [near, setNear] = useState<Grip | null>(null);
  const held = useRef<{ grip: Grip; from: Place; begun: boolean } | null>(null);
  const { seen, moving } = points;
  const marks = useGlide(mode === "points" ? points.marks : noMarks, !moving);
  const shared = { size, area, view, onView, backdrop, ink: (compared.diff ?? compared.last)?.ink };

  const choose = (place: Place) => {
    points.hold(null);
    onShape(points.drawing ? (shapeUnder(points.drawing, place.x, place.y, place.unit * 5)?.index ?? null) : null);
  };
  const hand: Hand = {
    down: (place, event) => {
      const touch = event.pointerType !== "mouse";
      // A finger first chooses a point with a tap. Only then it can drag it, so that moving the drawing never moves a point.
      const grip = touch ? (seen && Math.hypot(seen.x - place.x, seen.y - place.y) < place.unit * finger ? seen : null) : points.find(place.x, place.y, place.unit * mouse);
      if (!grip) return false;
      held.current = { grip, from: place, begun: false };
      if (!touch) points.hold(grip);
      return true;
    },
    drag: (place, event) => {
      const now = held.current;
      if (!now) return;
      if (!now.begun) points.begin(now.grip, now.from.x, now.from.y);
      now.begun = true;
      points.drag(place.x, place.y, { free: event.altKey, straight: event.shiftKey, digits: digitsAt(place.unit) });
    },
    up: () => {
      if (held.current?.begun) points.end();
      held.current = null;
    },
    hover: (place) => {
      const grip = place && points.find(place.x, place.y, place.unit * mouse);
      if (!sameGrip(grip, near)) setNear(grip);
    },
    tap: (place, event) => {
      const grip = event.pointerType === "mouse" ? null : points.find(place.x, place.y, place.unit * finger);
      if (grip) points.hold(grip);
      else choose(place);
    },
    key: (event, unit) => {
      const by = (gridStep(1 / unit) / 10) * (event.shiftKey ? 10 : 1);
      const actions: Record<string, (() => void) | undefined> = {
        PageDown: () => points.step(1),
        PageUp: () => points.step(-1),
        ArrowLeft: seen ? () => points.nudge(-by, 0) : undefined,
        ArrowRight: seen ? () => points.nudge(by, 0) : undefined,
        ArrowUp: seen ? () => points.nudge(0, -by) : undefined,
        ArrowDown: seen ? () => points.nudge(0, by) : undefined,
        Insert: seen?.part === "node" ? points.add : undefined,
        Delete: seen ? points.remove : shape ? onRemoveShape : undefined,
        Backspace: seen ? points.remove : shape ? onRemoveShape : undefined,
        Escape: seen ? () => points.hold(null) : shape ? () => onShape(null) : undefined,
      };
      const action = actions[event.key];
      action?.();
      return Boolean(action);
    },
  };

  const slide = (event: PointerEvent<HTMLElement>) => {
    const board = event.currentTarget.parentElement?.getBoundingClientRect();
    if (board && event.currentTarget.hasPointerCapture(event.pointerId)) setCut(Math.min(1, Math.max(0, (event.clientX - board.left) / board.width)));
  };
  const slideKey = (event: KeyboardEvent) => {
    const by = event.shiftKey ? 0.1 : 0.02;
    const next = ({ ArrowLeft: cut - by, ArrowDown: cut - by, ArrowRight: cut + by, ArrowUp: cut + by, Home: 0, End: 1 } as Record<string, number | undefined>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setCut(Math.min(1, Math.max(0, next)));
  };

  const at = (grip: Grip): CSSProperties => ({ left: `${((grip.x - area.x) / area.width) * 100}%`, top: `${((grip.y - area.y) / area.height) * 100}%` });
  const labels = (
    <>
      <span className="canvas-label start">{t("Original")}</span>
      <span className="canvas-label end">{t("Optimised")}</span>
    </>
  );
  const { points: total } = points.count;
  return (
    <section className="board" aria-label={t("Drawing")} aria-busy={busy}>
      <div className="board-head">
        <fieldset className="choice modes">
          <legend className="unseen">Comparison mode</legend>
          {MODES.map(({ id, label, icon: Icon }) => (
            <label key={id} title={t(label)}>
              <input type="radio" name="mode" checked={mode === id} onChange={() => onMode(id)} aria-label={t(label)} />
              <span>
                <Icon size={17} aria-hidden="true" />
                <em>{t(label)}</em>
              </span>
            </label>
          ))}
        </fieldset>
        <Verdict diff={compared.diff} waiting={!output} onShow={() => onMode("diff")} />
      </div>
      <div className="notices">{notice}</div>
      {mode === "side" ? (
        <div className="pair">
          <Canvas {...shared} label={t("Original")} over={<span className="canvas-label start">{t("Original")}</span>}>
            {before}
          </Canvas>
          <Canvas {...shared} label={t("Optimised")} over={<span className="canvas-label start">{t("Optimised")}</span>}>
            {after}
          </Canvas>
        </div>
      ) : mode === "slider" ? (
        <Canvas
          {...shared}
          label={t("Original and optimised drawing")}
          over={
            <>
              {labels}
              {/* biome-ignore lint/a11y/useSemanticElements: a range input could not be placed on the drawing */}
              <span
                className="divide"
                role="slider"
                tabIndex={0}
                aria-label={t("Position of the divider between original and optimised")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(cut * 100)}
                style={{ left: `${cut * 100}%` }}
                onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                onPointerMove={slide}
                onKeyDown={slideKey}
              />
            </>
          }
        >
          <div className="half before" style={{ "--cut": cut } as CSSProperties}>
            {before}
          </div>
          <div className="half after" style={{ "--cut": cut } as CSSProperties}>
            {after}
          </div>
        </Canvas>
      ) : mode === "diff" ? (
        <Canvas {...shared} label={t("Pixels that changed, in magenta")} over={compared.last ? <span className="canvas-label start">{plural(compared.last.changed, "{total} changed pixel", "{total} changed pixels", { total: amount(compared.last.changed) })}</span> : null}>
          <div className="faded">{still}</div>
          <Changed diff={compared.last} />
        </Canvas>
      ) : (
        <Canvas {...shared} label={t("The drawing with its points")} describedBy="board-keys" hand={hand} cursor={moving ? "grabbing" : near ? "grab" : undefined}>
          {still}
          {shape && points.drawing ? (
            <svg className="marks" viewBox={`${area.x} ${area.y} ${area.width} ${area.height}`} preserveAspectRatio="none" aria-hidden="true">
              <path className="marks-shape" d={outlineOf(shape)} />
            </svg>
          ) : null}
          <Marks marks={marks} box={area} quiet={total > 400} />
          {near && !moving && !sameGrip(near, seen) ? <span className="ring hover" data-part={near.part} style={at(near)} /> : null}
          {seen ? <span className="ring" data-part={seen.part} style={at(seen)} /> : null}
        </Canvas>
      )}
      <p className="unseen" id="board-keys">
        Page Up and Page Down choose a point, the arrow keys move it, Delete removes it.
      </p>
      <p className="unseen" role="status">
        {seen && !moving && mode === "points" ? t("Point at {x}, {y}", { x: amount(seen.x, 2), y: amount(seen.y, 2) }) : ""}
      </p>
      <div className="board-foot" data-chosen={(mode === "points" && (points.held || shape)) || undefined}>
        {mode === "points" ? (
          points.held || shape ? (
            <Inspector points={points} shape={shape} onRemoveShape={onRemoveShape} onClose={() => (points.held ? points.hold(null) : onShape(null))} />
          ) : (
            <PointsHint total={total} crowded={points.crowded} placed={(points.drawing?.placed ?? 0) > 0} />
          )
        ) : mode === "diff" && compared.last ? (
          <p className="board-hint">{t("Compared at {size} pixels.", { size: amount(Math.max(compared.last?.marks.width ?? 0, compared.last?.marks.height ?? 0)) })}</p>
        ) : (
          <p className="board-hint" data-long="">
            {t("Zoom with the wheel or two fingers, drag to move the drawing.")}
          </p>
        )}
        <div className="board-view">
          <button
            type="button"
            className="icon-button"
            aria-label={t("Preview background")}
            title={t(BACKDROPS.find(({ id }) => id === backdrop)?.label ?? "")}
            onClick={() => onBackdrop(BACKDROPS[(BACKDROPS.findIndex(({ id }) => id === backdrop) + 1) % BACKDROPS.length].id)}
          >
            <Contrast size={18} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label={t("Zoom out")} title={t("Zoom out")} onClick={zoom.out}>
            <Minus size={18} aria-hidden="true" />
          </button>
          <button type="button" className="board-zoom" title={t("Show at actual size (100%)")} onClick={zoom.full}>
            {view.zoom === null ? t("Fitted") : `${amount(view.zoom * 100)}%`}
          </button>
          <button type="button" className="icon-button" aria-label={t("Zoom in")} title={t("Zoom in")} onClick={zoom.in}>
            <Plus size={18} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label={t("Fit to view")} title={view.zoom === null && !view.x && !view.y ? t("The whole drawing is in view") : t("Fit to view")} disabled={view.zoom === null && !view.x && !view.y} onClick={zoom.fit}>
            <Maximize size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="board-ruler">
        <Ruler value={precision} max={FINEST} onValue={onPrecision} changed={stops.map((stop) => stop?.changed)} weights={stops.map((stop) => stop?.bytes)} />
      </div>
    </section>
  );
}
