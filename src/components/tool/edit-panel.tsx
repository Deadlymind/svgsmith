"use client";

import { useId, useMemo, useState } from "react";
import { Check, Crop, FlipHorizontal2, FlipVertical2, Loader2, Pipette, Redo2, RotateCcw, RotateCw, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { t, plural } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Notice, Problem } from "./messages";
import { changeStrokeWidth, getViewBox, listColors, normalizeColor, padViewBox, replaceColor, setViewBox, toCurrentColor, transformSvg, type Turn } from "@/lib/svg/edit";
import { num, type ViewBox } from "@/lib/svg/parse";
import { contentBounds } from "@/lib/svg/raster";
import type { SvgFile } from "./use-workspace";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div>
        <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{title}</h3>
        {hint && <p className="mt-1 text-xs leading-snug text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function ColorRow({ color, count, properties, onReplace }: { color: string; count: number; properties: string[]; onReplace: (to: string) => void }) {
  useLocale();
  const [draft, setDraft] = useState(color);
  const id = useId();
  const trimmed = draft.trim();
  const keyword = /^(currentcolor|none|transparent)$/i.test(trimmed);
  const valid = keyword || normalizeColor(trimmed) !== null;
  const changed = valid && (keyword || normalizeColor(trimmed) !== color);
  const apply = () => {
    if (changed) onReplace(keyword ? (trimmed.toLowerCase() === "currentcolor" ? "currentColor" : trimmed.toLowerCase()) : trimmed);
  };
  return (
    <li className="flex items-center gap-2">
      <span className="canvas-checker size-7 shrink-0 overflow-hidden rounded-md border" style={{ backgroundSize: "8px 8px" }} aria-hidden="true">
        <span className="block size-full" style={{ backgroundColor: color }} />
      </span>
      <div dir="ltr" translate="no" className="min-w-0 flex-1">
        <div className="tabular truncate font-mono text-xs">{color}</div>
        <div className="truncate text-[11px] text-muted-foreground">
          {count}× · {properties.join(", ")}
        </div>
      </div>
      <label className="relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md border focus-within:ring-3 focus-within:ring-ring/50" title="Pick a replacement colour">
        <span translate="no" className="sr-only">{t("Pick a replacement for {color}", { color })}</span>
        <span className="absolute inset-0 flex items-center justify-center bg-muted">
          <Pipette className="size-3.5 text-muted-foreground" aria-hidden="true" />
        </span>
        <input
          type="color"
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          value={/^#[0-9a-f]{6}$/i.test(trimmed) ? trimmed : color.slice(0, 7)}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <Input
        id={id}
        dir="ltr"
        translate="no"
        aria-label={t("Replace {color} with", { color })}
        aria-invalid={!valid}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") apply();
        }}
        spellCheck={false}
        className="h-7 w-[92px] px-2 font-mono text-xs"
      />
      <Button size="icon-sm" variant={changed ? "default" : "outline"} disabled={!changed} onClick={apply} translate="no" aria-label={t("Replace {color} with {value}", { color, value: trimmed })}>
        <Check />
      </Button>
    </li>
  );
}

function ViewBoxFields({ box, onApply }: { box: ViewBox; onApply: (box: ViewBox) => void }) {
  const [draft, setDraft] = useState({ x: num(box.x), y: num(box.y), width: num(box.width), height: num(box.height) });
  const parsed = { x: Number(draft.x), y: Number(draft.y), width: Number(draft.width), height: Number(draft.height) };
  const valid = Object.values(draft).every((v) => v.trim() !== "") && Object.values(parsed).every(Number.isFinite) && parsed.width > 0 && parsed.height > 0;
  const changed = valid && (parsed.x !== box.x || parsed.y !== box.y || parsed.width !== box.width || parsed.height !== box.height);
  const fields = [
    ["x", "X"],
    ["y", "Y"],
    ["width", "Width"],
    ["height", "Height"],
  ] as const;
  return (
    <form
      className="flex items-end gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (changed) onApply(parsed);
      }}
    >
      {fields.map(([key, label]) => (
        <label key={key} className="min-w-0 flex-1">
          <span className="mb-1 block text-[11px] text-muted-foreground">{label}</span>
          <Input dir="ltr" inputMode="decimal" value={draft[key]} onChange={(event) => setDraft((d) => ({ ...d, [key]: event.target.value }))} className="tabular h-8 px-2 text-xs" />
        </label>
      ))}
      <Button type="submit" size="sm" className="h-8" disabled={!changed}>
        Apply
      </Button>
    </form>
  );
}

const TURNS: { id: Turn; label: string; icon: typeof RotateCw }[] = [
  { id: "flip-h", label: "Flip horizontally", icon: FlipHorizontal2 },
  { id: "flip-v", label: "Flip vertically", icon: FlipVertical2 },
  { id: "rotate-ccw", label: "Rotate 90° left", icon: RotateCcw },
  { id: "rotate-cw", label: "Rotate 90° right", icon: RotateCw },
];

interface EditPanelProps {
  file: SvgFile;
  onCommit: (source: string) => void;
  onUndo: () => void;
  onRedo: () => void;
}

export function EditPanel({ file, onCommit, onUndo, onRedo }: EditPanelProps) {
  const { source } = file;
  const colors = useMemo(() => listColors(source), [source]);
  const box = useMemo(() => getViewBox(source), [source]);
  const [padding, setPadding] = useState("2");
  const [strokeMode, setStrokeMode] = useState<"multiply" | "set">("multiply");
  const [strokeAmount, setStrokeAmount] = useState("1.5");
  const [measuring, setMeasuring] = useState(false);
  const paddingId = useId();
  const strokeId = useId();

  /** Runs an edit and reports a problem as a toast instead of breaking the panel. */
  const attempt = (edit: () => string, done?: React.ReactNode) => {
    try {
      const next = edit();
      if (next === source) {
        toast.info("Nothing to change.");
        return;
      }
      onCommit(next);
      if (done) toast.success(done);
    } catch (error) {
      toast.error(<Problem error={error} fallback="That edit could not be applied." />);
    }
  };

  const cropToContent = async () => {
    setMeasuring(true);
    try {
      const bounds = await contentBounds(source);
      attempt(() => setViewBox(source, bounds), <Notice text={() => t("viewBox cropped to {width} × {height}", { width: num(bounds.width), height: num(bounds.height) })} />);
    } catch (error) {
      toast.error(<Problem error={error} fallback="The content could not be measured." />);
    } finally {
      setMeasuring(false);
    }
  };

  const paddingValue = Number(padding);
  const strokeValue = Number(strokeAmount);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5">
        <Button variant="outline" size="sm" onClick={onUndo} disabled={file.past.length === 0}>
          <Undo2 /> Undo
        </Button>
        <Button variant="outline" size="sm" onClick={onRedo} disabled={file.future.length === 0}>
          <Redo2 /> Redo
        </Button>
        <Button variant="ghost" size="sm" className="ms-auto text-muted-foreground" onClick={() => onCommit(file.original)} disabled={source === file.original}>
          Reset to original
        </Button>
      </div>

      <Section title="Colours" hint={colors.length === 0 ? "This file sets no colours of its own. Shapes without a fill are drawn in black." : "Every colour the file sets. Type a new value or pick one, then confirm."}>
        {colors.length > 0 && (
          <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {colors.map((c) => (
              <ColorRow
                key={c.color}
                {...c}
                onReplace={(to) => attempt(() => replaceColor(source, c.color, to), <Notice text={() => plural(c.count, "Replaced {color} in {count} place", "Replaced {color} in {count} places", { color: c.color })} />)}
              />
            ))}
          </ul>
        )}
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() =>
            attempt(() => {
              const result = toCurrentColor(source);
              return result.count > 0 ? result.svg : source;
            }, "Fills and strokes now use currentColor")
          }
        >
          Switch fills and strokes to currentColor
        </Button>
      </Section>

      <Section title="viewBox" hint="The window onto the drawing. Crop it to the artwork, or add breathing room around it.">
        {box ? (
          <ViewBoxFields key={`${box.x} ${box.y} ${box.width} ${box.height}`} box={box} onApply={(next) => attempt(() => setViewBox(source, next), "viewBox updated")} />
        ) : (
          <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">This file has no viewBox and no width and height to derive one from.</p>
        )}
        <div className="flex flex-wrap items-end gap-1.5">
          <Button variant="outline" size="sm" className="h-8" onClick={cropToContent} disabled={measuring}>
            {measuring ? <Loader2 className="animate-spin" /> : <Crop />} Crop to content
          </Button>
          <div className="ms-auto flex items-end gap-1.5">
            <div>
              <Label htmlFor={paddingId} className="mb-1 block text-[11px] font-normal text-muted-foreground">
                Padding (units)
              </Label>
              <Input id={paddingId} dir="ltr" inputMode="decimal" value={padding} onChange={(event) => setPadding(event.target.value)} className="tabular h-8 w-20 px-2 text-xs" />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              disabled={padding.trim() === "" || !Number.isFinite(paddingValue) || paddingValue === 0}
              onClick={() => attempt(() => padViewBox(source, paddingValue), <Notice text={() => paddingValue > 0
                ? plural(Number(num(paddingValue)), "Added {count} unit of padding", "Added {count} units of padding")
                : plural(Number(num(-paddingValue)), "Removed {count} unit of padding", "Removed {count} units of padding")
              } />)}
            >
              Add
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Flip and rotate">
        <div className="grid grid-cols-4 gap-1.5">
          {TURNS.map((turn) => (
            <Button key={turn.id} variant="outline" className="h-9" aria-label={turn.label} title={turn.label} onClick={() => attempt(() => transformSvg(source, turn.id))}>
              <turn.icon />
            </Button>
          ))}
        </div>
      </Section>

      <Section title="Stroke width" hint="Changes every stroke in the file at once: attributes, inline styles and CSS rules.">
        <div className="flex items-end gap-1.5">
          <div className="min-w-0 flex-1">
            <span className="mb-1 block text-[11px] text-muted-foreground">Change</span>
            <Select value={strokeMode} onValueChange={(value) => setStrokeMode(value as "multiply" | "set")}>
              <SelectTrigger className="h-8 w-full text-xs" aria-label="How to change the stroke width">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="multiply">Multiply by</SelectItem>
                <SelectItem value="set">Set to</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor={strokeId} className="mb-1 block text-[11px] font-normal text-muted-foreground">
              {strokeMode === "multiply" ? "Factor" : "Width"}
            </Label>
            <Input id={strokeId} dir="ltr" inputMode="decimal" value={strokeAmount} onChange={(event) => setStrokeAmount(event.target.value)} className="tabular h-8 w-20 px-2 text-xs" />
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            disabled={strokeAmount.trim() === "" || !Number.isFinite(strokeValue) || strokeValue < 0}
            onClick={() => {
              try {
                const result = changeStrokeWidth(source, strokeMode, strokeValue);
                if (result.svg === source) toast.info("Nothing to change.");
                else {
                  onCommit(result.svg);
                  toast.success(<Notice text={() => plural(result.count, "Stroke width changed in {count} place", "Stroke width changed in {count} places")} />);
                }
              } catch (error) {
                toast.error(<Problem error={error} fallback="The stroke width could not be changed." />);
              }
            }}
          >
            Apply
          </Button>
        </div>
      </Section>
    </div>
  );
}
