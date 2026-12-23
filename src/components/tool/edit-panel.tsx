"use client";
import { Crop, FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { NumberField } from "@/components/parts/number-field";
import { TextField } from "@/components/parts/text-field";
import { type Names, readNames, writeNames } from "@/lib/svg/access";
import { normalizeColor } from "@/lib/svg/color";
import { traitsOf } from "@/lib/svg/traits";
import { changeStrokeWidth, type ColorUse, getViewBox, listColors, padViewBox, replaceColor, setViewBox, toCurrentColor, transformSvg, type Turn } from "@/lib/svg/edit";
import { finerBy, num, type ViewBox } from "@/lib/svg/parse";
import { boundsOf, readDrawing, snapBox, sticksOut } from "@/lib/svg/drawing";
import { contentBounds } from "@/lib/svg/raster";
import type { Desk, Item } from "./use-work";

export const TURNS: { id: Turn; label: string; icon: typeof RotateCw }[] = [
  { id: "flip-h", label: "Flip horizontally", icon: FlipHorizontal2 },
  { id: "flip-v", label: "Flip vertically", icon: FlipVertical2 },
  { id: "rotate-ccw", label: "Rotate 90° left", icon: RotateCcw },
  { id: "rotate-cw", label: "Rotate 90° right", icon: RotateCw },
];

const messageOf = (error: unknown, fallback: string) => (error instanceof Error && error.message ? t(error.message) : t(fallback));

/** Six digits for the colour field of the browser, which knows nothing else. Null for colours it cannot show. */
function asHex(color: string): string | null {
  const plain = normalizeColor(color);
  if (!plain) return null;
  if (/^#[0-9a-f]{6}$/i.test(plain)) return plain;
  return /^#[0-9a-f]{3}$/i.test(plain) ? `#${[...plain.slice(1)].map((digit) => digit + digit).join("")}` : null;
}

/** One colour of the file. A click on the swatch opens the picker, and the drawing follows it. */
function Colour({ use: { color, count, properties }, source, onEdit, onUndo }: { use: ColorUse; source: string; onEdit: (source: string, label?: string) => void; onUndo: () => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  /** The file as it was when the picker was opened: every colour on the way replaces the first one, never another. */
  const base = useRef<{ source: string; color: string; made: string } | null>(null);
  const wrong = typed !== null && normalizeColor(typed) === null;
  const put = (value: string) => {
    const next = value.trim();
    if (!next || next.toLowerCase() === color.toLowerCase()) return;
    if (normalizeColor(next) === null) return void toast.error(t("“{text}” is not a colour", { text: next }), { id: "edit", description: t("Try a name, #rrggbb, rgb() or hsl().") });
    onEdit(replaceColor(source, color, next));
    toast.success(plural(count, "Replaced {color} in {count} place", "Replaced {color} in {count} places", { color }), { id: "edit", action: { label: t("Undo"), onClick: onUndo } });
  };
  return (
    <li className="colour">
      <span className="swatch checks">
        <i style={{ background: color }} />
        <input
          type="color"
          value={asHex(color) ?? "#000000"}
          aria-label={t("Pick a replacement for {color}", { color })}
          onFocus={() => {
            base.current = null;
          }}
          onChange={(event) => {
            // After an undo, or any other change in between, it starts anew.
            const from = base.current?.made === source ? base.current : { source, color, made: "" };
            const first = from !== base.current;
            const made = replaceColor(from.source, from.color, event.currentTarget.value);
            base.current = { ...from, made };
            onEdit(made, first ? undefined : "on");
          }}
          onBlur={() => {
            base.current = null;
          }}
        />
      </span>
      <input
        className="input"
        dir="ltr"
        translate="no"
        data-user-content=""
        spellCheck={false}
        autoComplete="off"
        value={typed ?? color}
        aria-label={t("Replace {color} with", { color })}
        aria-invalid={wrong || undefined}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setTyped(event.currentTarget.value)}
        onBlur={() => {
          if (typed !== null) put(typed);
          setTyped(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setTyped(null);
        }}
      />
      <small title={properties.join(", ")}>{plural(count, "{count} place", "{count} places")}</small>
    </li>
  );
}

const SIDES = [
  ["x", "Left"],
  ["y", "Top"],
  ["width", "Width"],
  ["height", "Height"],
] as const;

type Props = { desk: Desk; item: Item };

export function EditPanel({ desk, item }: Props) {
  const { source } = item;
  const colours = useMemo(() => listColors(source), [source]);
  const box = useMemo(() => getViewBox(source), [source]);
  const names = useMemo(() => readNames(source), [source]);
  const digits = 4 + (box ? finerBy(box.width, box.height) : 0);
  const outside = useMemo(() => {
    const drawing = readDrawing(source);
    return drawing !== null && sticksOut(drawing.box, boundsOf(drawing));
  }, [source]);
  const [padding, setPadding] = useState(2);
  const [how, setHow] = useState<"multiply" | "set">("multiply");
  const [factor, setFactor] = useState(1.5);
  const [measuring, setMeasuring] = useState(false);
  /** The markup on the bench at the moment. Null once the panel is gone. */
  const now = useRef<string | null>(null);
  useEffect(() => {
    now.current = source;
    return () => {
      now.current = null;
    };
  }, [source]);
  const id = useId();

  /** Makes a change, and says so when it cannot be made or changes nothing. */
  const attempt = (make: () => string, done?: string | (() => string), description?: string) => {
    try {
      const next = make();
      if (next === source) return void toast(t("Nothing to change."));
      desk.edit(next);
      if (done) toast.success(typeof done === "string" ? done : done(), { id: "edit", description, action: { label: t("Undo"), onClick: desk.history.undo } });
    } catch (error) {
      toast.error(messageOf(error, "That edit could not be applied."));
    }
  };
  const crop = async () => {
    setMeasuring(true);
    try {
      const drawing = readDrawing(source);
      const bounds = snapBox(await contentBounds(source), drawing && boundsOf(drawing));
      // A large file takes a moment to measure. By then another one may be on the bench, or this one has been changed.
      if (now.current !== source) return;
      const [width, height] = [bounds.width, bounds.height].map((value) => num(value, 4 + finerBy(bounds.width, bounds.height)));
      attempt(() => setViewBox(source, bounds), t("viewBox cropped to {width} × {height}", { width, height }), traitsOf(source).moving ? t("Measured at rest: look whether the animation still has room.") : undefined);
    } catch (error) {
      toast.error(messageOf(error, "The content could not be measured."));
    } finally {
      setMeasuring(false);
    }
  };
  /** For fields: what is written there counts at once, and needs no message. */
  const write = (make: () => string, label: string) => {
    try {
      desk.edit(make(), label);
    } catch (error) {
      toast.error(messageOf(error, "That edit could not be applied."), { id: "edit" });
    }
  };
  const side = (key: keyof ViewBox, value: number) => {
    if (box) write(() => setViewBox(source, { ...box, [key]: value }), "viewbox");
  };
  const name = (next: Partial<Names>) => write(() => writeNames(source, { ...names, ...next }), "names");

  return (
    <>
      <div className="panel-head">
        <h2>Edit</h2>
        <button type="button" className="button small" disabled={source === item.original} title={source === item.original ? t("Nothing has been changed yet") : undefined} onClick={() => attempt(() => item.original, t("Back to the file as it was opened"))}>
          Reset to original
        </button>
      </div>

      <section className="field">
        <h3>Colours</h3>
        {colours.length ? (
          <ul className="colours">
            {colours.map((use, index) => (
              // The colour itself cannot be the key: it changes while somebody picks another one.
              <Colour key={index} use={use} source={source} onEdit={desk.edit} onUndo={desk.history.undo} />
            ))}
          </ul>
        ) : (
          <p className="note">This file sets no colours of its own. Shapes without a fill are drawn in black.</p>
        )}
        <button
          type="button"
          className="button small"
          onClick={() =>
            attempt(() => toCurrentColor(source), t("Fills and strokes now use currentColor"))
          }
        >
          Use currentColor
        </button>
      </section>

      <section className="field">
        <h3>Turn and mirror</h3>
        <div className="turns">
          {TURNS.map(({ id: turn, label, icon: Icon }) => (
            <button key={turn} type="button" className="button small" aria-label={t(label)} title={t(label)} onClick={() => attempt(() => transformSvg(source, turn))}>
              <Icon size={19} aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      <section className="field">
        <h3 translate="no">viewBox</h3>
        <p className="note">The window onto the drawing. Crop it to the artwork, or add breathing room around it.</p>
        {box ? (
          <div className="sides">
            {SIDES.map(([key, label]) => (
              <label key={key}>
                <span>{t(label)}</span>
                <NumberField value={box[key]} digits={digits} min={key === "width" || key === "height" ? 10 ** -digits : undefined} onValue={(value) => side(key, value)} />
              </label>
            ))}
          </div>
        ) : (
          <p className="note">This file has no viewBox and no width and height to derive one from.</p>
        )}
        {outside ? <p className="note">Part of the drawing lies outside this window. Nobody sees it, but it stays in the file.</p> : null}
        <button type="button" className="button small" disabled={measuring} aria-busy={measuring} onClick={() => void crop()}>
          <Crop size={17} aria-hidden="true" />
          Crop to content
        </button>
        <div className="row">
          <label className="grow" htmlFor={`${id}-pad`}>
            Padding (units)
          </label>
          <NumberField id={`${id}-pad`} value={padding} digits={digits} onValue={setPadding} />
          <button
            type="button"
            className="button small"
            disabled={padding === 0}
            title={padding === 0 ? t("Enter how much to add, or a negative number to take some away") : undefined}
            onClick={() =>
              attempt(
                () => padViewBox(source, padding),
                padding > 0 ? plural(padding, "Added {count} unit of padding", "Added {count} units of padding") : plural(-padding, "Removed {count} unit of padding", "Removed {count} units of padding"),
              )
            }
          >
            Add
          </button>
        </div>
      </section>

      <section className="field">
        <h3>Stroke width</h3>
        <p className="note">Changes every stroke in the file at once: attributes, inline styles and CSS rules.</p>
        <div className="row">
          <select className="input grow" aria-label={t("How to change the stroke width")} value={how} onChange={(event) => setHow(event.currentTarget.value as "multiply" | "set")}>
            <option value="multiply">{t("Multiply by")}</option>
            <option value="set">{t("Set to")}</option>
          </select>
          <NumberField value={factor} digits={4} min={0} aria-label={how === "multiply" ? t("Factor") : t("Width")} onValue={setFactor} />
          <button
            type="button"
            className="button small"
            onClick={() => {
              let count = 0;
              attempt(
                () => {
                  const made = changeStrokeWidth(source, how, factor);
                  count = made.count;
                  return made.svg;
                },
                () => plural(count, "Stroke width changed in {count} place", "Stroke width changed in {count} places"),
              );
            }}
          >
            Apply
          </button>
        </div>
      </section>

      <section className="field">
        <h3>For screen readers</h3>
        <label className="stack">
          <span>Title</span>
          <TextField data-user-content="" value={names.title} placeholder={t("What the picture shows")} disabled={names.decorative} onValue={(title) => name({ title })} />
        </label>
        <label className="stack">
          <span>Description</span>
          <TextField data-user-content="" rows={2} value={names.description} disabled={names.decorative} onValue={(description) => name({ description })} />
        </label>
        <label className="switch">
          <input type="checkbox" role="switch" checked={names.decorative} onChange={(event) => write(() => writeNames(source, { title: "", description: "", decorative: event.currentTarget.checked }), "decorative")} />
          <span>Only decoration</span>
          <small>Screen readers skip the picture.</small>
        </label>
        {!desk.work.settings.plugins.removeTitle || !names.title ? null : <p className="note bad">{t("The step “Remove <title>” is on and takes the title out again.")}</p>}
      </section>
    </>
  );
}
