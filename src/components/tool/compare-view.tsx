"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Columns2, Diff as DiffIcon, Maximize, Minus, Plus, SplitSquareHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { type Diff, svgDataUri } from "@/lib/svg/raster";
import { cn } from "@/lib/utils";

type Mode = "slider" | "side" | "diff";
type Backdrop = "checker" | "light" | "dark";
/** `zoom: null` means "fit the image to the panel". x and y move the image off-centre, in pixels. */
type View = { zoom: number | null; x: number; y: number };

const FIT: View = { zoom: null, x: 0, y: 0 };
const GAP = 8;

const MODES: { id: Mode; label: string; icon: typeof Columns2 }[] = [
  { id: "slider", label: "Slider", icon: SplitSquareHorizontal },
  { id: "side", label: "Side by side", icon: Columns2 },
  { id: "diff", label: "Difference", icon: DiffIcon },
];

const BACKDROPS: { id: Backdrop; label: string; className: string }[] = [
  { id: "checker", label: "Checkerboard background", className: "canvas-checker" },
  { id: "light", label: "Light background", className: "canvas-light" },
  { id: "dark", label: "Dark background", className: "canvas-dark" },
];

interface StageProps {
  label: string;
  backdrop: Backdrop;
  className?: string;
  children: React.ReactNode;
  onPan: (dx: number, dy: number) => void;
  onZoomAt: (factor: number, x: number, y: number) => void;
  onFit: () => void;
  onActualSize: () => void;
}

/** One preview panel: drag to pan, wheel to zoom, arrow keys and + − 0 1 from the keyboard. */
function Stage({ label, backdrop, className, children, onPan, onZoomAt, onFit, onActualSize }: StageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [grabbing, setGrabbing] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Registered by hand because React's wheel listener is passive and cannot stop the page scrolling.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      onZoomAt(Math.exp(-delta * 0.0016), event.clientX - rect.left, event.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [onZoomAt]);

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={0}
      aria-label={`${label}. Drag or use the arrow keys to pan, scroll or press plus and minus to zoom, 0 to fit, 1 for actual size.`}
      className={cn(
        "relative touch-none overflow-hidden rounded-lg border outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        BACKDROPS.find((b) => b.id === backdrop)?.className,
        grabbing ? "cursor-grabbing" : "cursor-grab",
        className,
      )}
      onPointerDown={(event) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest("[data-no-pan]")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        setGrabbing(true);
      }}
      onPointerMove={(event) => {
        const state = drag.current;
        if (!state || state.id !== event.pointerId) return;
        onPan(event.clientX - state.x, event.clientY - state.y);
        state.x = event.clientX;
        state.y = event.clientY;
      }}
      onPointerUp={() => {
        drag.current = null;
        setGrabbing(false);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setGrabbing(false);
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const step = event.shiftKey ? 120 : 40;
        const handled = (() => {
          switch (event.key) {
            case "ArrowLeft":
              return onPan(step, 0), true;
            case "ArrowRight":
              return onPan(-step, 0), true;
            case "ArrowUp":
              return onPan(0, step), true;
            case "ArrowDown":
              return onPan(0, -step), true;
            case "+":
            case "=":
              return onZoomAt(1.25, rect.width / 2, rect.height / 2), true;
            case "-":
            case "_":
              return onZoomAt(0.8, rect.width / 2, rect.height / 2), true;
            case "0":
              return onFit(), true;
            case "1":
              return onActualSize(), true;
            default:
              return false;
          }
        })();
        if (handled) event.preventDefault();
      }}
    >
      {children}
    </div>
  );
}

function Tag({ children, side }: { children: React.ReactNode; side: "left" | "right" }) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute top-2 z-10 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-medium tracking-wide text-white uppercase backdrop-blur-sm",
        side === "left" ? "left-2" : "right-2",
      )}
    >
      {children}
    </span>
  );
}

interface CompareViewProps {
  /** The markup before optimising. */
  before: string;
  /** The optimised markup, or null while there is none to show. */
  after: string | null;
  /** Natural size of the original, in CSS pixels. */
  width: number;
  height: number;
  diff: Diff | null;
  className?: string;
}

export function CompareView({ before, after, width, height, diff, className }: CompareViewProps) {
  const lang = useLocale();
  const [mode, setMode] = useState<Mode>("slider");
  const [backdrop, setBackdrop] = useState<Backdrop>("checker");
  const [view, setView] = useState<View>(FIT);
  const [split, setSplit] = useState(50);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const beforeUri = useMemo(() => svgDataUri(before), [before]);
  const afterUri = useMemo(() => (after === null ? null : svgDataUri(after)), [after]);

  const shownMode: Mode = mode === "diff" && !diff ? "slider" : mode;
  const panelWidth = shownMode === "side" ? Math.max(0, (size.width - GAP) / 2) : size.width;
  const panelHeight = size.height;
  const fitZoom = panelWidth > 0 && panelHeight > 0 ? Math.min(panelWidth / width, panelHeight / height) * 0.86 : 1;
  const zoom = view.zoom ?? fitZoom;
  const minZoom = Math.min(fitZoom / 4, 0.05);
  const maxZoom = Math.max(64, fitZoom * 8);

  const pan = useCallback((dx: number, dy: number) => {
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  }, []);

  const zoomAt = useCallback(
    (factor: number, px: number, py: number) => {
      setView((v) => {
        const current = v.zoom ?? fitZoom;
        const next = Math.min(maxZoom, Math.max(minZoom, current * factor));
        const k = next / current;
        // Keep the point under the cursor where it is while everything else scales around it.
        const cx = px - panelWidth / 2 - v.x;
        const cy = py - panelHeight / 2 - v.y;
        return { zoom: next, x: v.x - cx * (k - 1), y: v.y - cy * (k - 1) };
      });
    },
    [fitZoom, maxZoom, minZoom, panelWidth, panelHeight],
  );

  const fit = useCallback(() => setView(FIT), []);
  const actualSize = useCallback(() => setView({ zoom: 1, x: 0, y: 0 }), []);

  const imageStyle: React.CSSProperties = {
    position: "absolute",
    width: width * zoom,
    height: height * zoom,
    left: (panelWidth - width * zoom) / 2 + view.x,
    top: (panelHeight - height * zoom) / 2 + view.y,
    maxWidth: "none",
  };

  const picture = (uri: string | null, alt: string, extra?: React.CSSProperties) =>
    uri && size.width > 0 ? (
      // The untrusted SVG is only ever shown through <img>, where scripts cannot run and nothing external loads.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={uri} alt={alt} draggable={false} style={{ ...imageStyle, ...extra }} className="select-none" />
    ) : null;

  const stageProps = { backdrop, onPan: pan, onZoomAt: zoomAt, onFit: fit, onActualSize: actualSize };

  const moveSplit = (clientX: number, target: HTMLElement) => {
    const rect = target.closest("[role=group]")!.getBoundingClientRect();
    setSplit(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
  };

  return (
    <div className={cn("flex min-h-0 flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex rounded-lg border bg-muted/50 p-0.5" role="radiogroup" aria-label="Comparison mode">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={shownMode === m.id}
              disabled={m.id === "diff" && !diff}
              onClick={() => setMode(m.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
                shownMode === m.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <m.icon className="size-3.5" />
              <span className="max-sm:sr-only">{m.label}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Preview background">
          {BACKDROPS.map((b) => (
            <Tooltip key={b.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  role="radio"
                  aria-checked={backdrop === b.id}
                  aria-label={b.label}
                  onClick={() => setBackdrop(b.id)}
                  className={cn(
                    "size-6 rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    b.className,
                    backdrop === b.id ? "ring-2 ring-brand ring-offset-1 ring-offset-background" : "hover:ring-2 hover:ring-border",
                  )}
                  style={b.id === "checker" ? { backgroundSize: "8px 8px" } : undefined}
                />
              </TooltipTrigger>
              <TooltipContent>{b.label}</TooltipContent>
            </Tooltip>
          ))}
        </div>
        <div className="ms-auto flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" aria-label="Zoom out" onClick={() => zoomAt(0.8, panelWidth / 2, panelHeight / 2)}>
            <Minus />
          </Button>
          <button
            type="button"
            onClick={actualSize}
            className="tabular w-14 rounded-md py-1 text-center text-xs text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            translate="no"
            aria-label={t("Zoom {zoom} percent. Show at actual size", { zoom: Math.round(zoom * 100) })}
            title={t("Show at actual size (100%)")}
            dir="ltr"
          >
            {zoom >= 10 ? Math.round(zoom * 100).toLocaleString(lang) : Math.round(zoom * 100)}%
          </button>
          <Button variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => zoomAt(1.25, panelWidth / 2, panelHeight / 2)}>
            <Plus />
          </Button>
          <Button variant="ghost" size="sm" className="h-auto min-h-8 max-w-36 whitespace-normal" onClick={fit} aria-label="Fit to view">
            <Maximize /> Fit
          </Button>
        </div>
      </div>

      <div ref={frame} className="relative min-h-0 flex-1" style={shownMode === "side" ? { display: "flex", gap: GAP } : undefined}>
        {shownMode === "slider" && (
          <Stage label="Before and after preview" className="absolute inset-0" {...stageProps}>
            {picture(beforeUri, "Original SVG")}
            {afterUri && (
              <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${split}%)` }}>
                <div className={cn("absolute inset-0", BACKDROPS.find((b) => b.id === backdrop)?.className)} />
                {picture(afterUri, "Optimised SVG")}
              </div>
            )}
            <Tag side="left">Original</Tag>
            {afterUri && <Tag side="right">Optimised</Tag>}
            {afterUri && (
              <div className="absolute inset-y-0 z-10 w-0" style={{ left: `${split}%` }} data-no-pan>
                <div className="absolute inset-y-0 -left-px w-0.5 bg-brand shadow-[0_0_0_1px_rgba(0,0,0,0.25)]" />
                <button
                  type="button"
                  role="slider"
                  aria-label="Position of the divider between original and optimised"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(split)}
                  aria-orientation="horizontal"
                  className="absolute top-1/2 left-0 flex h-10 w-6 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full border-2 border-white bg-brand text-brand-foreground shadow-md outline-none focus-visible:ring-3 focus-visible:ring-ring"
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    moveSplit(event.clientX, event.currentTarget);
                  }}
                  onPointerMove={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) moveSplit(event.clientX, event.currentTarget);
                  }}
                  onKeyDown={(event) => {
                    const step = event.shiftKey ? 10 : 2;
                    if (event.key === "ArrowLeft") setSplit((s) => Math.max(0, s - step));
                    else if (event.key === "ArrowRight") setSplit((s) => Math.min(100, s + step));
                    else if (event.key === "Home") setSplit(0);
                    else if (event.key === "End") setSplit(100);
                    else return;
                    event.preventDefault();
                  }}
                >
                  <svg viewBox="0 0 12 16" className="size-3" aria-hidden="true">
                    <path d="M4 3 1 8l3 5M8 3l3 5-3 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            )}
          </Stage>
        )}

        {shownMode === "side" && (
          <>
            <Stage label="Original preview" className="h-full min-w-0 flex-1" {...stageProps}>
              {picture(beforeUri, "Original SVG")}
              <Tag side="left">Original</Tag>
            </Stage>
            <Stage label="Optimised preview" className="h-full min-w-0 flex-1" {...stageProps}>
              {picture(afterUri, "Optimised SVG")}
              <Tag side="left">Optimised</Tag>
            </Stage>
          </>
        )}

        {shownMode === "diff" && diff && (
          <Stage label="Difference between original and optimised" className="absolute inset-0" {...stageProps}>
            {picture(diff.image, "Pixels that changed, in magenta", { imageRendering: "pixelated" })}
            <Tag side="left">Changed pixels</Tag>
          </Stage>
        )}
      </div>
    </div>
  );
}
