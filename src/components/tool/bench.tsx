"use client";
import { Clapperboard, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { type CSSProperties, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { t } from "@/i18n";
import { useDifference } from "@/components/parts/use-difference";
import { type How, usePoints } from "@/components/parts/use-points";
import { useCommands } from "@/kit";
import { amount } from "@/lib/format";
import { readDrawing, removeShape, shapeAt } from "@/lib/svg/drawing";
import type { Outcome, Result } from "@/lib/svg/engine";
import { bytesOf } from "@/lib/svg/optimize";
import { counterpart } from "@/lib/svg/pick";
import { reportTotal, unsafeParts } from "@/lib/svg/sanitize";
import { localizedReport } from "@/lib/svg/summary";
import { startOfLine } from "@/lib/svg/text-diff";
import { Board, type Mode, MODES } from "./board";
import type { Backdrop } from "./canvas";
import { Editor, Output } from "./code-pane";
import { Divider } from "./divider";
import { FINEST, type Stop } from "./use-stops";
import type { Desk, Item } from "./use-work";
import { FIT, fitZoom, type View, within, zoomAt } from "./view";

export type Tab = "result" | "source";
/** What stays the same when another file comes onto the bench. */
export type Looks = {
  mode: Mode;
  backdrop: Backdrop;
  tab: Tab;
  share: number;
  set: (looks: Partial<Pick<Looks, "mode" | "backdrop" | "tab" | "share">>) => void;
};

type Props = {
  desk: Desk;
  item: Item;
  outcome: Outcome | undefined;
  last: Result | null;
  stops: Stop[];
  looks: Looks;
  /** Brings the code into sight on small screens. */
  onCode: () => void;
};

/** More points than this are only shown for one shape at a time. */
const most = 3000;
const nothing = { x: 0, y: 0, width: 300, height: 150 };

/** One file: its drawing, its code and the divider between them. */
export function Bench({ desk, item, outcome, last, stops, looks, onCode }: Props) {
  const { settings } = desk.work;
  const { mode, tab, share } = looks;
  const [view, setView] = useState<View>(FIT);
  const [chosen, setChosen] = useState<number | null>(null);
  const bench = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const errorId = useId();

  const output = last?.output ?? "";
  const change = (source: string, how: How) => desk.edit(source, how === "on" ? "on" : how === "nudge" ? `nudge-${item.id}` : undefined);
  const points = usePoints({ source: item.source, output: output || item.source, digits: 2, change, only: chosen, most });
  const { drawing, shown, held } = points;
  const shape = chosen !== null && drawing ? (shapeAt(drawing, chosen) ?? null) : null;
  const target = shape ?? (held && drawing ? (shapeAt(drawing, held.shape) ?? null) : null);
  const found = useMemo(() => (target && shown ? counterpart(target, shown) : null), [target, shown]);
  // While the markup has a mistake the board keeps the last drawing that could be read.
  const before = useMemo(() => (drawing || !last ? null : readDrawing(last.source)), [drawing, last]);
  const { area, size } = drawing ?? before ?? { area: nothing, size: nothing };
  const compared = useDifference(last?.source ?? null, last?.output ?? null);

  // The stop in use is known at once, all others only after they have been tried.
  const here: Stop = { bytes: last?.after.raw, changed: compared.diff ? compared.diff.changed > 0 : undefined };
  const scale = Array.from({ length: FINEST + 1 }, (_, stop) => (stop === last?.settings.precision ? { ...stops[stop], ...here } : stops[stop]));

  const drop = () => {
    if (!drawing || !shape) return;
    points.hold(null);
    setChosen(null);
    desk.edit(removeShape(drawing, shape));
  };

  const room = () => bench.current?.querySelector(".canvas")?.getBoundingClientRect() ?? { width: 800, height: 600 };
  const zoom = {
    in: () => setView((now) => zoomAt(now, room(), size, 1.4, 0, 0)),
    out: () => setView((now) => zoomAt(now, room(), size, 1 / 1.4, 0, 0)),
    fit: () => setView(FIT),
    full: () => setView((now) => within({ zoom: 1, x: now.x, y: now.y }, room(), size)),
  };
  /** Zooms onto the chosen shape or point. */
  const closer = () => {
    const around = target && drawing ? points.marks : [];
    if (!around.length) return zoom.in();
    const [xs, ys] = [around.map(({ x }) => x), around.map(({ y }) => y)];
    const [left, top, right, bottom] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const [perX, perY] = [size.width / area.width, size.height / area.height];
    const fit = fitZoom(room(), { width: Math.max((right - left) * perX, size.width / 40), height: Math.max((bottom - top) * perY, size.height / 40) });
    setView(within({ zoom: fit, x: -((left + right) / 2 - area.x - area.width / 2) * perX * fit, y: -((top + bottom) / 2 - area.y - area.height / 2) * perY * fit }, room(), size));
  };

  const failed = outcome?.status === "error" ? outcome : null;
  const goTo = (line: number, column = 1) => {
    flushSync(() => {
      onCode();
      looks.set({ tab: "source" });
    });
    const at = startOfLine(item.source, line) + Math.max(0, column - 1);
    field.current?.focus();
    field.current?.setSelectionRange(at, at);
  };
  const moving = !failed && last?.moving ? (
    <div className="notice">
      <Clapperboard size={18} aria-hidden="true" />
      <p>{t("This file is animated. Steps that would break the animation are left out. Slider and Side by side play it, Points and Difference show the drawing at rest.")}</p>
    </div>
  ) : null;
  const unsafe = useMemo(() => (settings.sanitize ? 0 : unsafeParts(item.source).length), [settings.sanitize, item.source]);
  const notice = failed ? (
    <div className="notice" data-tone="bad" role="alert">
      <TriangleAlert size={18} aria-hidden="true" />
      <p id={errorId}>
        {failed.stage === "parse" ? t("The markup has an error. Showing the last valid version.") : t("The optimiser could not read this file. Showing the last version that worked.")}{" "}
        <span translate="no" dir="ltr">
          {failed.message}
        </span>
      </p>
      {failed.line ? (
        <button type="button" className="button small" onClick={() => goTo(failed.line as number, failed.column)}>
          {t("Go to line {line}", { line: amount(failed.line) })}
        </button>
      ) : null}
    </div>
  ) : unsafe ? (
    <div className="notice" data-tone="warn">
      <ShieldAlert size={18} aria-hidden="true" />
      <p>{t("Script stripping is off: the output keeps any scripts and external references")}</p>
      <button type="button" className="button small" onClick={() => desk.set({ sanitize: true })}>
        Strip them
      </button>
    </div>
  ) : last && reportTotal(last.removed) ? (
    <div className="notice">
      <ShieldCheck size={18} aria-hidden="true" />
      <p>{t("Stripped {items}", { items: localizedReport(last.removed) })}</p>
    </div>
  ) : null;

  useCommands([
    ...MODES.map(({ id, label }, index) => ({ id: `mode-${id}`, group: "Drawing", title: t(label), keys: ["p", "c", "b", "d"][index], when: mode !== id, run: () => looks.set({ mode: id }) })),
    { id: "zoom-in", group: "Drawing", title: t("Zoom in"), keys: ["+", "="], run: zoom.in },
    { id: "zoom-out", group: "Drawing", title: t("Zoom out"), keys: "-", run: zoom.out },
    { id: "zoom-fit", group: "Drawing", title: t("Fit to view"), keys: "0", run: zoom.fit },
    { id: "zoom-full", group: "Drawing", title: t("Show at actual size (100%)"), keys: "1", run: zoom.full },
    { id: "zoom-chosen", group: "Drawing", title: t("Zoom to the selection"), keys: "2", when: Boolean(target), run: closer },
    { id: "point-next", group: "Points", title: t("Choose the next or the previous point"), keys: ["pagedown", "pageup"], onlyKeys: true },
    { id: "point-move", group: "Points", title: t("Move the point by a tenth of a square"), keys: ["left", "right", "up", "down"], onlyKeys: true },
    { id: "point-far", group: "Points", title: t("Move the point by a whole square"), keys: "shift+left", onlyKeys: true },
    { id: "point-delete", group: "Points", title: t("Delete the point or the shape"), keys: ["delete", "backspace"], onlyKeys: true },
    { id: "point-add", group: "Points", title: t("Add a point after this one"), keys: "insert", onlyKeys: true },
    { id: "point-clear", group: "Points", title: t("Clear the selection"), keys: "escape", onlyKeys: true },
  ]);

  return (
    <div ref={bench} className="bench" style={{ "--share": `${share * 100}%` } as CSSProperties}>
      <Board
        name={item.name}
        source={last?.source ?? item.source}
        output={output || item.source}
        size={size}
        area={area}
        points={points}
        shape={shape}
        onShape={setChosen}
        onRemoveShape={drop}
        mode={mode}
        onMode={(next) => looks.set({ mode: next })}
        view={view}
        onView={setView}
        zoom={zoom}
        backdrop={looks.backdrop}
        onBackdrop={(backdrop) => looks.set({ backdrop })}
        compared={compared}
        precision={settings.precision}
        onPrecision={(precision) => desk.set({ precision }, "precision")}
        stops={scale}
        animated={last?.moving ?? false}
        notice={
          <>
            {notice}
            {moving}
          </>
        }
        busy={!outcome}
      />
      <Divider share={share} onShare={(next) => looks.set({ share: next })} />
      <section className="code" aria-label={t("Code")}>
        <div className="code-head">
          <fieldset className="choice">
            <legend className="unseen">Which markup to show</legend>
            <label>
              <input type="radio" name="tab" checked={tab === "result"} onChange={() => looks.set({ tab: "result" })} />
              <span>Result</span>
            </label>
            <label>
              <input type="radio" name="tab" checked={tab === "source"} onChange={() => looks.set({ tab: "source" })} />
              <span>Source</span>
            </label>
          </fieldset>
          <p>
            {tab === "source"
              ? t("{bytes} bytes, edit freely", { bytes: amount(failed?.bytes ?? last?.before.raw ?? bytesOf(item.source)) })
              : last
                ? t("{bytes} bytes, {gzip} gzipped", { bytes: amount(last.after.raw), gzip: amount(last.after.gzip) })
                : null}
          </p>
        </div>
        {tab === "source" ? (
          <Editor
            field={field}
            value={item.source}
            onChange={(source) => desk.edit(source, `typing-${item.id}`)}
            onUndo={desk.history.undo}
            onRedo={desk.history.redo}
            errorLine={failed?.line}
            errorId={failed ? errorId : undefined}
            label={t("Source of {file}", { file: item.name })}
            part={target ? { from: target.tag.start, to: target.tag.end } : null}
          />
        ) : (
          <Output text={output} decimals={last?.settings.precision ?? 0} part={found ? { from: found.tag.start, to: found.tag.end } : null} label={t("Optimised markup of {file}", { file: item.name })} />
        )}
      </section>
    </div>
  );
}
