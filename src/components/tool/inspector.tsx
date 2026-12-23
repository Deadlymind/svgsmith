"use client";
import { Plus, Trash2, X } from "lucide-react";
import { t } from "@/i18n";
import { NumberField } from "@/components/parts/number-field";
import type { Points } from "@/components/parts/use-points";
import { amount } from "@/lib/format";
import type { DrawnShape } from "@/lib/svg/drawing";
import { bytesOf } from "@/lib/svg/optimize";
import { finerBy } from "@/lib/svg/parse";

type Props = { points: Points; shape: DrawnShape | null; onRemoveShape: () => void; onClose: () => void };

/** The held point in figures, or the chosen shape, and what can be done with it. */
export function Inspector({ points, shape, onRemoveShape, onClose }: Props) {
  const { held, drawing } = points;
  const close = (
    <button type="button" className="icon-button" aria-label={t("Clear the selection")} title={t("Clear the selection")} onClick={onClose}>
      <X size={18} aria-hidden="true" />
    </button>
  );
  if (held) {
    const what = held.part === "node" ? t("Point") : t("Handle");
    const digits = 3 + (drawing ? finerBy(drawing.box.width, drawing.box.height) : 0);
    return (
      <div className="inspector" role="group" aria-label={what}>
        <span className="inspector-what">{what}</span>
        <label>
          <span translate="no">X</span>
          <NumberField value={held.x} digits={digits} onValue={(x) => points.place(x, held.y)} />
        </label>
        <label>
          <span translate="no">Y</span>
          <NumberField value={held.y} digits={digits} onValue={(y) => points.place(held.x, y)} />
        </label>
        {held.part === "node" ? (
          <button type="button" className="icon-button" aria-label={t("Add a point after this one")} title={t("Add a point after this one")} onClick={points.add}>
            <Plus size={19} aria-hidden="true" />
          </button>
        ) : null}
        <button type="button" className="icon-button" aria-label={held.part === "node" ? t("Delete this point") : t("Fold this handle in")} title={held.part === "node" ? t("Delete this point") : t("Fold this handle in")} onClick={points.remove}>
          <Trash2 size={18} aria-hidden="true" />
        </button>
        {close}
      </div>
    );
  }
  if (!shape || !drawing) return null;
  const text = drawing.markup.source.slice(shape.tag.start, shape.tag.end);
  return (
    <div className="inspector" role="group" aria-label={t("Chosen shape")}>
      <span className="inspector-what">
        <b translate="no" dir="ltr">{`<${shape.tag.name}>`}</b> {t("{points} points, {bytes} bytes in the source", { points: amount(points.count.points), bytes: amount(bytesOf(text)) })}
      </span>
      <button type="button" className="icon-button" aria-label={t("Delete this shape")} title={t("Delete this shape")} onClick={onRemoveShape}>
        <Trash2 size={18} aria-hidden="true" />
      </button>
      {close}
    </div>
  );
}
