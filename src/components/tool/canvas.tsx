"use client";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { ViewBox } from "@/lib/svg/parse";
import { fitZoom, gridStep, type Size, type View, within, zoomAt } from "./view";

export type Backdrop = "grid" | "checker" | "light" | "dark";
/** A place in the drawing. */
export type Place = { x: number; y: number; /** Units of the drawing in one pixel of the screen. */ unit: number };

/** What a mode of the artboard does with the pointer. Everything it leaves alone moves the drawing. */
export type Hand = {
  /** True when it takes hold of something. */
  down: (place: Place, event: PointerEvent) => boolean;
  drag: (place: Place, event: PointerEvent) => void;
  up: () => void;
  hover: (place: Place | null) => void;
  tap: (place: Place, event: PointerEvent) => void;
  key: (event: KeyboardEvent, unit: number) => boolean;
};

type Props = {
  label: string;
  describedBy?: string;
  size: Size;
  area: ViewBox;
  view: View;
  onView: (change: (now: View) => View) => void;
  backdrop: Backdrop;
  /** The drawing is so dark, or so light, that the film turns the other way under it. */
  ink?: "dark" | "light" | null;
  hand?: Hand;
  cursor?: string;
  /** What lies on the board and not on the drawing: labels, the divider. */
  over?: ReactNode;
  children: ReactNode;
};

type Press = { kind: "hand" | "pan" | "pinch"; id: number; x: number; y: number; moved: boolean };
/** A click is not a drag, and a fingertip is never quite still. */
const slack = (event: PointerEvent) => (event.pointerType === "mouse" ? 2 : 8);
const arrows: Record<string, [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/** The board itself: wheel and pinch zoom, dragging moves the drawing, arrow keys do so in steps. */
export function Canvas({ label, describedBy, size, area, view, onView, backdrop, ink, hand, cursor, over, children }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const hands = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ view: View; far: number; x: number; y: number } | null>(null);
  const [panning, setPanning] = useState(false);
  const [room, setRoom] = useState<Size | null>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const watch = new ResizeObserver(([entry]) => setRoom({ width: entry.contentRect.width, height: entry.contentRect.height }));
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  const boxOf = () => (root.current as HTMLDivElement).getBoundingClientRect();
  /** A place on the screen, counted from the middle of the board. */
  const fromMiddle = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const { left, top, width, height } = boxOf();
    return { x: clientX - left - width / 2, y: clientY - top - height / 2 };
  };
  const placeOf = (event: { clientX: number; clientY: number }): Place => {
    const at = fromMiddle(event);
    const zoom = view.zoom ?? fitZoom(boxOf(), size);
    const [width, height] = [size.width * zoom, size.height * zoom];
    return { x: area.x + ((at.x - view.x) / width + 0.5) * area.width, y: area.y + ((at.y - view.y) / height + 0.5) * area.height, unit: area.width / width };
  };

  // React listens to the wheel passively, which could not keep the page from scrolling along.
  const wheel = useRef<(event: WheelEvent) => void>(() => undefined);
  useEffect(() => {
    wheel.current = (event) => {
      event.preventDefault();
      const by = event.deltaMode === 1 ? 16 : 1;
      if (event.shiftKey) onView((now) => within({ ...now, x: now.x - (event.deltaX || event.deltaY) * by }, boxOf(), size));
      else {
        const { x, y } = fromMiddle(event);
        onView((now) => zoomAt(now, boxOf(), size, Math.exp(-event.deltaY * by * (event.ctrlKey ? 0.01 : 0.0016)), x, y));
      }
    };
  });
  useEffect(() => {
    const element = root.current;
    const turn = (event: WheelEvent) => wheel.current(event);
    element?.addEventListener("wheel", turn, { passive: false });
    return () => element?.removeEventListener("wheel", turn);
  }, []);

  const two = () => {
    const [a, b] = [...hands.current.values()];
    return { far: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), ...fromMiddle({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }) };
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest("button, [role=slider]")) return;
    if (event.button !== 0 && event.button !== 1) return;
    hands.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (hands.current.size === 2) {
      if (press.current?.kind === "hand") hand?.up();
      press.current = { kind: "pinch", id: -1, x: 0, y: 0, moved: true };
      pinch.current = { view, ...two() };
      return;
    }
    if (hands.current.size > 2) return;
    const taken = event.button === 0 && hand?.down(placeOf(event), event);
    press.current = { kind: taken ? "hand" : "pan", id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  };
  const move = (event: PointerEvent) => {
    const known = hands.current.get(event.pointerId);
    if (!known) {
      if (event.pointerType === "mouse") hand?.hover(placeOf(event));
      return;
    }
    hands.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const now = press.current;
    if (now?.kind === "pinch" && pinch.current && hands.current.size === 2) {
      const [from, to] = [pinch.current, two()];
      onView(() => {
        const zoomed = zoomAt(from.view, boxOf(), size, to.far / from.far, from.x, from.y);
        return within({ ...zoomed, x: zoomed.x + to.x - from.x, y: zoomed.y + to.y - from.y }, boxOf(), size);
      });
      return;
    }
    if (now?.id !== event.pointerId) return;
    if (!now.moved && Math.hypot(event.clientX - now.x, event.clientY - now.y) <= slack(event)) return;
    now.moved = true;
    if (now.kind === "hand") {
      hand?.drag(placeOf(event), event);
      return;
    }
    if (!panning) setPanning(true);
    const [dx, dy] = [event.clientX - now.x, event.clientY - now.y];
    [now.x, now.y] = [event.clientX, event.clientY];
    onView((before) => within({ ...before, x: before.x + dx, y: before.y + dy }, boxOf(), size));
  };
  const up = (event: PointerEvent) => {
    if (!hands.current.delete(event.pointerId)) return;
    const now = press.current;
    if (now?.kind === "pinch") {
      // The finger that stays does nothing until it is lifted as well.
      if (!hands.current.size) press.current = null;
      return;
    }
    if (now?.id !== event.pointerId) return;
    press.current = null;
    setPanning(false);
    // What was taken when the pointer went down is not looked for a second time.
    if (now.kind === "hand") hand?.up();
    else if (!now.moved && event.type === "pointerup" && event.button === 0) hand?.tap(placeOf(event), event);
  };
  const key = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    const unit = area.width / (size.width * (view.zoom ?? fitZoom(boxOf(), size)));
    if (hand?.key(event, unit)) return event.preventDefault();
    const way = arrows[event.key];
    if (!way) return;
    event.preventDefault();
    const by = event.shiftKey ? 200 : 40;
    onView((now) => within({ ...now, x: now.x + way[0] * by, y: now.y + way[1] * by }, boxOf(), size));
  };

  // Until the room has been measured, and on the server, an ordinary window is assumed.
  const zoom = view.zoom ?? (room && room.width > 0 ? fitZoom(room, size) : 760 / size.width);
  const perUnit = (size.width * zoom) / area.width;
  const step = gridStep(perUnit);
  const shift = (from: number) => `${(((-from % (step * 10)) + step * 10) % (step * 10)) / step}`;
  const film: CSSProperties = {
    "--ratio": size.width / size.height,
    "--units": area.width / step,
    "--from-x": shift(area.x),
    "--from-y": shift(area.y),
    "--room": room ? `${room.width}px` : "100cqw",
    "--pan": `${view.x}px`,
    ...(view.zoom === null ? null : { width: size.width * view.zoom }),
    translate: `${view.x}px ${view.y}px`,
  } as CSSProperties;
  return (
    <div
      ref={root}
      className="canvas"
      dir="ltr"
      role="application"
      tabIndex={0}
      aria-label={label}
      aria-describedby={describedBy}
      data-backdrop={backdrop}
      data-ink={ink ?? undefined}
      data-panning={panning || undefined}
      style={cursor ? { cursor } : undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => hand?.hover(null)}
      onKeyDown={key}
    >
      <div className="film" style={film}>
        {children}
      </div>
      {over}
    </div>
  );
}
