"use client";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { t } from "@/i18n";
import { Changed } from "./changed";
import { Marks, useGlide } from "./marks";
import type { Points } from "./use-points";
import { type Grip, type Mark, sameGrip } from "@/lib/svg/grips";
import { printPath } from "@/lib/svg/path";
import { shapeAt } from "@/lib/svg/drawing";
import type { ViewBox } from "@/lib/svg/parse";
import { type Diff, svgDataUri } from "@/lib/svg/raster";
import "./stage.css";

/** How close a pointer has to come, in pixels of the screen. */
const mouse = 14;
const finger = 30;
/** A click is not a drag. */
const slack = 2;
const none: Mark[] = [];

type Props = {
  svg: string;
  /** What the picture shows. */
  alt: string;
  box: ViewBox;
  points: Points;
  showPoints: boolean;
  diff: Diff | null;
  /** One step of the arrow keys, in units of the drawing. */
  step: number;
  onTouch?: () => void;
};

/** The drawing on the film, with points that can be dragged, chosen with a tap, or walked through with the keyboard. */
export function Stage({ svg, alt, box, points, showPoints, diff, step, onTouch = () => undefined }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: number; x: number; y: number; from: { x: number; y: number }; grip: Grip; begun: boolean } | null>(null);
  const [near, setNear] = useState<Grip | null>(null);
  const marks = useGlide(showPoints ? points.marks : none, !points.moving);
  const { seen, moving } = points;

  const place = (event: PointerEvent) => {
    const { left, top, width } = (area.current as HTMLDivElement).getBoundingClientRect();
    const scale = box.width / width;
    return { x: box.x + (event.clientX - left) * scale, y: box.y + (event.clientY - top) * scale, scale };
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    onTouch();
    const { x, y, scale } = place(event);
    const grip = points.find(x, y, scale * (event.pointerType === "mouse" ? mouse : finger));
    if (event.pointerType !== "mouse" && !(event.target as Element).closest(".ring")) return;
    if (!grip) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    press.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: { x, y }, grip, begun: false };
    points.hold(grip);
  };
  const move = (event: PointerEvent) => {
    const { x, y, scale } = place(event);
    const now = press.current;
    if (now?.id === event.pointerId) {
      if (!now.begun && Math.hypot(event.clientX - now.x, event.clientY - now.y) > slack) {
        now.begun = true;
        points.begin(now.grip, now.from.x, now.from.y);
      }
      if (now.begun) points.drag(x, y, { free: event.altKey, straight: event.shiftKey });
      return;
    }
    if (event.pointerType !== "mouse") return;
    onTouch();
    const grip = points.find(x, y, scale * mouse);
    if (!sameGrip(grip, near)) setNear(grip);
  };
  const up = (event: PointerEvent) => {
    const now = press.current;
    if (now?.id !== event.pointerId) return;
    press.current = null;
    if (now.begun) points.end();
  };
  const tap = (event: React.MouseEvent) => {
    // A finger chooses first and drags the ring afterwards, so that the page can still be scrolled.
    const { left, top, width } = (area.current as HTMLDivElement).getBoundingClientRect();
    const scale = box.width / width;
    if ((event.nativeEvent as globalThis.PointerEvent).pointerType === "mouse") return;
    points.hold(points.find(box.x + (event.clientX - left) * scale, box.y + (event.clientY - top) * scale, scale * finger));
  };
  const key = (event: KeyboardEvent) => {
    const by = step * (event.shiftKey ? 10 : 1);
    const actions: Record<string, (() => void) | undefined> = {
      PageDown: () => points.step(1),
      PageUp: () => points.step(-1),
      ArrowLeft: seen ? () => points.nudge(-by, 0) : undefined,
      ArrowRight: seen ? () => points.nudge(by, 0) : undefined,
      ArrowUp: seen ? () => points.nudge(0, -by) : undefined,
      ArrowDown: seen ? () => points.nudge(0, by) : undefined,
      Delete: seen ? points.remove : undefined,
      Backspace: seen ? points.remove : undefined,
      Escape: seen ? () => points.hold(null) : undefined,
    };
    const action = actions[event.key];
    if (!action || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    onTouch();
    action();
  };

  const at = (grip: Grip): CSSProperties => ({ left: `${((grip.x - box.x) / box.width) * 100}%`, top: `${((grip.y - box.y) / box.height) * 100}%` });
  const shape = moving && points.drawing && seen ? shapeAt(points.drawing, seen.shape) : undefined;
  return (
    <div
      ref={area}
      className="stage"
      dir="ltr"
      role="application"
      tabIndex={0}
      aria-label={t("The drawing with its points")}
      aria-describedby="stage-keys"
      data-near={near && !moving ? near.part : undefined}
      data-moving={moving || undefined}
      style={{ "--ratio": box.width / box.height, "--units": box.width } as CSSProperties}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => setNear(null)}
      onClick={tap}
      onKeyDown={key}
    >
      <img src={svgDataUri(svg)} alt={alt} decoding="sync" draggable={false} />
      <Changed diff={diff} />
      <Marks marks={marks} box={box} />
      {shape && points.drawing ? (
        <svg className="marks" viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden="true">
          <path className="marks-shape" d={printPath(shape.segments, 3)} transform={`matrix(${shape.matrix.join(" ")})`} />
        </svg>
      ) : null}
      {near && showPoints && !moving && !sameGrip(near, seen) ? <span className="ring hover" data-part={near.part} style={at(near)} /> : null}
      {seen ? <span className="ring" data-part={seen.part} style={at(seen)} /> : null}
    </div>
  );
}
