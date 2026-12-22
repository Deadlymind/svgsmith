"use client";
import { RotateCcw, Undo2 } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { useHistory } from "@/kit";
import { Ruler } from "@/components/parts/ruler";
import { Spotted, weightStyle } from "@/components/parts/figure";
import { difference, useDifference } from "@/components/parts/use-difference";
import { type How, usePoints } from "@/components/parts/use-points";
import { amount, changeText } from "@/lib/format";
import { shapeAt } from "@/lib/svg/drawing";
import { createEngine, type Engine } from "@/lib/svg/engine";
import { hotDigitsAround } from "@/lib/svg/hot";
import { bytesOf } from "@/lib/svg/optimize";
import { DEFAULT_SETTINGS } from "@/lib/svg/plugins";
import type { Diff } from "@/lib/svg/raster";
import { useLocale } from "@/use-locale";
import type { Rhinoceros } from "./data";
import { Stage } from "@/components/parts/stage";
import { useToolDoor } from "./use-tool-door";
import "@/components/parts/code.css";

/**
 * What the optimiser makes of an edited drawing. The untouched one comes with the page, for every number of decimals.
 * `from` is the drawing that `output` was made of. While somebody drags a point it is a moment behind.
 */
function useCut(source: string, precision: number, { source: original, cuts }: Rhinoceros) {
  const engine = useRef<Engine | null>(null);
  const [made, setMade] = useState<{ source: string; precision: number; output: string } | null>(null);
  const untouched = source === original;
  // What was made of an edit that has been taken back says nothing about the next one.
  if (untouched && made) setMade(null);
  useEffect(() => () => engine.current?.stop(), []);
  useEffect(() => {
    if (untouched) return;
    let live = true;
    engine.current ??= createEngine();
    void engine.current.process(source, { ...DEFAULT_SETTINGS, precision }).then((outcome) => {
      if (live && outcome?.status === "ok") setMade({ source, precision, output: outcome.output });
    });
    return () => {
      live = false;
    };
  }, [source, precision, untouched]);
  /** The optimiser is large. It is fetched as soon as somebody comes near the drawing. */
  const warmUp = () => {
    if (engine.current) return;
    engine.current = createEngine();
    void engine.current.process(original, { ...DEFAULT_SETTINGS, precision });
  };
  if (untouched || !made) return { from: original, output: cuts[precision], precision, warmUp };
  return { from: made.source, output: made.output, precision: made.precision, warmUp };
}

/** Which stops of the ruler change pixels, found out one after the other once the page is quiet. */
function useStops({ source, cuts }: Rhinoceros, start: number): (Diff | null | undefined)[] {
  const [stops, setStops] = useState<(Diff | null | undefined)[]>([]);
  useEffect(() => {
    let live = true;
    const order = [start, ...cuts.keys()].filter((stop, index, all) => all.indexOf(stop) === index);
    const next = async () => {
      const stop = order.shift();
      if (stop === undefined || !live) return;
      const diff = await difference(source, cuts[stop]);
      if (!live) return;
      setStops((before) => Object.assign([...before], { [stop]: diff }));
      timer = window.setTimeout(next, 60);
    };
    let timer = window.setTimeout(next, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [source, cuts, start]);
  return stops;
}

/** "120 points" with the number large above the word, in whatever order a language puts them. */
const Figure = ({ text, value }: { text: string; value: string }) => (
  <span>
    <Spotted text={text} value={value}>
      <b>{value}</b>
    </Spotted>
  </span>
);

/** The real output beside the drawing. The element that is being changed is set off and kept in view. */
function Output({ html, following }: { html: string; following: boolean }) {
  const window = useRef<HTMLPreElement>(null);
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const mark = window.current?.querySelector("mark");
      if (!window.current || !mark || !following) return setOffset(0);
      const [top, height, room] = [mark.offsetTop, mark.offsetHeight, window.current.clientHeight];
      setOffset((now) => (top - now >= 0 && top + Math.min(height, room / 2) - now <= room ? now : Math.max(0, top - room / 3)));
    });
    return () => cancelAnimationFrame(frame);
  }, [html, following]);
  return (
    <pre ref={window} className="hero-code" dir="ltr" translate="no" aria-label={t("Optimised markup")}>
      {/* Escaped in hotDigits: whatever the markup says, it stays text. */}
      <code style={{ translate: `0 ${-offset}px` }} dangerouslySetInnerHTML={{ __html: html }} />
    </pre>
  );
}

export function Hero({ sample, start }: { sample: Rhinoceros; start: number }) {
  useLocale();
  const { pick, field, open } = useToolDoor();
  const work = useHistory(sample.source);
  const [precision, setPrecision] = useState(start);
  const [showPoints, setShowPoints] = useState(true);
  const [showChanged, setShowChanged] = useState(true);
  const { from: source, output, precision: shownPrecision, warmUp } = useCut(work.value, precision, sample);
  const change = (next: string, how: How) => (how === "on" ? work.amend(next) : work.set(next, how === "nudge" ? "nudge" : undefined));
  const points = usePoints({ source: work.value, output, digits: 2, change });

  const untouched = work.value === sample.source;
  const stops = useStops(sample, start);
  const edited = useDifference(untouched ? null : source, untouched ? null : output, 160);
  const diff = untouched ? stops[precision] : (edited.diff ?? edited.last ?? stops[shownPrecision]);

  const bytes = bytesOf(output);
  const weight = amount(bytes);
  const [light, heavy] = useMemo(() => [bytesOf(sample.cuts[0]), bytesOf(sample.cuts[sample.cuts.length - 1])], [sample]);
  const { seen, shown, moving } = points;
  const element = seen && shown ? shapeAt(shown, seen.shape)?.tag : undefined;
  // While a point moves it is the one of the source, whose elements are counted differently.
  const [from, to] = !moving && element ? [element.start, element.end] : [0, 0];
  const html = useMemo(() => hotDigitsAround(output, shownPrecision, to ? { from, to } : null), [output, shownPrecision, from, to]);

  const box = points.drawing?.box ?? { x: 0, y: 0, width: 48, height: 29 };
  return (
    <section className="hero" aria-labelledby="hero-title">
      {field}
      <div className="hero-film">
        <h1 id="hero-title">Every point counts</h1>
        <p className="hero-lead">Shrink SVG files and see what every step costs the picture. Drag a point of the rhinoceros, or take decimals away.</p>
        <div className="hero-doors">
          <button type="button" className="button main" onClick={pick}>
            Choose SVG files
          </button>
          <button type="button" className="button" onClick={() => open({ files: [{ name: "rhinoceros.svg", text: work.value }], settings: { precision } })}>
            Edit the rhinoceros
          </button>
        </div>
        <Stage svg={output} alt={t("An iron-plated rhinoceros")} box={box} points={points} showPoints={showPoints} diff={showChanged ? (diff ?? null) : null} step={0.1} onTouch={warmUp} />
        <p className="unseen" id="stage-keys">
          Page Up and Page Down choose a point, the arrow keys move it, Delete removes it.
        </p>
        <p className="unseen" role="status">
          {seen && !moving ? t("Point at {x}, {y}", { x: amount(seen.x, 2), y: amount(seen.y, 2) }) : ""}
        </p>
        <div className="hero-ruler">
          <Ruler value={precision} max={sample.cuts.length - 1} onValue={setPrecision} changed={stops.map((one) => (one ? one.changed > 0 : undefined))} />
        </div>
        <div className="hero-readout">
          <label className="switch">
            <input type="checkbox" role="switch" checked={showPoints} onChange={(event) => setShowPoints(event.currentTarget.checked)} />
            <Figure text={plural(points.count.points, "{total} point", "{total} points", { total: amount(points.count.points) })} value={amount(points.count.points)} />
          </label>
          <label className="switch hero-changed">
            <input type="checkbox" role="switch" checked={showChanged} onChange={(event) => setShowChanged(event.currentTarget.checked)} />
            {diff ? <Figure text={plural(diff.changed, "{total} changed pixel", "{total} changed pixels", { total: amount(diff.changed) })} value={amount(diff.changed)} /> : <span>{t("Changed pixels")}</span>}
          </label>
        </div>
      </div>
      <div className="hero-file">
        <div className="hero-weight">
          <p>
            <Spotted text={plural(bytes, "{total} byte", "{total} bytes", { total: weight })} value={weight}>
              <strong style={weightStyle(bytes, light, heavy)}>{weight}</strong>
            </Spotted>
          </p>
          {untouched && !work.canUndo ? null : (
            <span className="hero-back">
              <button type="button" className="icon-button" aria-label={t("Undo")} title={work.canUndo ? t("Undo") : t("Nothing to undo")} disabled={!work.canUndo} onClick={work.undo}>
                <Undo2 size={20} aria-hidden="true" />
              </button>
              <button type="button" className="icon-button" aria-label={t("Reset to original")} title={t("Reset to original")} disabled={untouched} onClick={() => work.set(sample.source)}>
                <RotateCcw size={19} aria-hidden="true" />
              </button>
            </span>
          )}
        </div>
        <p className="hero-was">{t("{change} against the {bytes} bytes of the export", { change: changeText(sample.weight, bytes), bytes: amount(sample.weight) })}</p>
        <Output html={html} following={to > 0} />
      </div>
    </section>
  );
}
