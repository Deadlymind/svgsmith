"use client";
import { type ComponentProps, useState } from "react";

type Props = Omit<ComponentProps<"input">, "value" | "onChange" | "type" | "min" | "max"> & {
  value: number;
  min?: number;
  max?: number;
  /** Decimals that are kept. */
  digits?: number;
  onValue: (value: number) => void;
};

const plain = (value: number, digits: number) => String(Number(value.toFixed(digits)));

/** Reads "1.5", "1,5" and "−2". Null for anything that is not a number yet. */
export function readNumber(text: string): number | null {
  const tidy = text.trim().replace("−", "-").replace(",", ".");
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(tidy)) return null;
  return Number(tidy);
}

/**
 * A field that can be typed into key by key: what stands in it is only tidied up when it is left. Numbers
 * that fit are passed on at once, others wait. The arrow keys count, ten at a time with Shift.
 */
export function NumberField({ value, min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY, digits = 0, onValue, className = "", ...rest }: Props) {
  const [typed, setTyped] = useState<string | null>(null);
  const number = typed === null ? null : readNumber(typed);
  const wrong = typed !== null && (number === null || number < min || number > max);
  const give = (next: number) => {
    const fitting = Number(Math.min(max, Math.max(min, next)).toFixed(digits));
    if (fitting !== value) onValue(fitting);
    return fitting;
  };
  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      dir="ltr"
      className={`input ${className}`}
      value={typed ?? plain(value, digits)}
      min={Number.isFinite(min) ? min : undefined}
      max={Number.isFinite(max) ? max : undefined}
      aria-invalid={wrong || undefined}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const text = event.currentTarget.value;
        setTyped(text);
        const next = readNumber(text);
        if (next !== null && next >= min && next <= max && Number(next.toFixed(digits)) !== value) onValue(Number(next.toFixed(digits)));
      }}
      onBlur={() => {
        if (number !== null) give(number);
        setTyped(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape" && typed !== null) {
          event.stopPropagation();
          setTyped(null);
        }
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        const step = (event.shiftKey ? 10 : 1) * (event.key === "ArrowUp" ? 1 : -1);
        setTyped(plain(give((number ?? value) + step), digits));
      }}
    />
  );
}
