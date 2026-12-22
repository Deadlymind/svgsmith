"use client";
import { type CSSProperties, useId } from "react";
import { plural, t } from "@/i18n";
import { amount } from "@/lib/format";
import { useLocale } from "@/use-locale";
import { NumberField } from "./number-field";
import "./ruler.css";

/** Lines between two stops. They get closer the more decimals there are, like the numbers they stand for. */
const between = [2, 3, 5, 8, 12, 17, 23, 30];

function Scale({ max }: { max: number }) {
  let fine = "";
  let main = "";
  for (let stop = 0; stop <= max; stop += 1) {
    main += `M${stop * 100} 0V20`;
    if (stop === max) break;
    const parts = between[stop];
    for (let line = 1; line < parts; line += 1) fine += `M${(stop * 100 + (line * 100) / parts).toFixed(1)} 0V${line * 2 === parts ? 13 : 9}`;
  }
  return (
    <svg className="ruler-lines" viewBox={`0 0 ${max * 100} 20`} preserveAspectRatio="none" aria-hidden="true">
      <path d={fine} />
      <path className="ruler-main" d={main} />
    </svg>
  );
}

type Props = {
  value: number;
  max: number;
  onValue: (value: number) => void;
  /** For every stop whether pixels of the picture change there. Nothing while that is not known. */
  changed?: readonly (boolean | undefined)[];
  /** For every stop what the file weighs there. */
  weights?: readonly (number | undefined)[];
};

/** How many decimals the coordinates keep. */
export function Ruler({ value, max, onValue, changed = [], weights = [] }: Props) {
  useLocale();
  const id = useId();
  return (
    <div className="ruler">
      <label className="ruler-name" htmlFor={id}>
        Decimals
      </label>
      <NumberField id={id} className="ruler-field" value={value} min={0} max={max} onValue={onValue} />
      <div className="ruler-scale" dir="ltr" style={{ "--stops": max } as CSSProperties}>
        <Scale max={max} />
        <input
          type="range"
          min={0}
          max={max}
          step={1}
          value={value}
          aria-label={t("Decimals")}
          aria-valuetext={[plural(value, "{count} decimal", "{count} decimals"), weights[value] ? plural(weights[value], "{total} byte", "{total} bytes", { total: amount(weights[value]) }) : "", changed[value] ? t("the picture changes") : ""].filter(Boolean).join(", ")}
          onChange={(event) => onValue(Number(event.currentTarget.value))}
        />
        <div className="ruler-stops" aria-hidden="true">
          {Array.from({ length: max + 1 }, (_, stop) => (
            <span key={stop} data-changed={changed[stop] || undefined} data-now={stop === value || undefined}>
              <b>{stop}</b>
              {weights[stop] === undefined ? null : <small>{amount(weights[stop])}</small>}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
