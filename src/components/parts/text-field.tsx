"use client";
import { type ComponentProps, useState } from "react";

type Props = Omit<ComponentProps<"input">, "value" | "onChange"> & { value: string; onValue: (value: string) => void; /** With lines, for longer texts. */ rows?: number };

/**
 * A field whose value is tidied up where it is kept: a blank at the end is dropped there, for example. What
 * somebody is writing stays as it was typed until the field is left.
 */
export function TextField({ value, onValue, rows, className = "", ...rest }: Props) {
  const [typed, setTyped] = useState<string | null>(null);
  const shared = {
    className: `input ${className}`,
    value: typed ?? value,
    onBlur: () => setTyped(null),
    onChange: (event: { currentTarget: { value: string } }) => {
      setTyped(event.currentTarget.value);
      onValue(event.currentTarget.value);
    },
  };
  if (rows) return <textarea {...(rest as ComponentProps<"textarea">)} {...shared} rows={rows} />;
  return <input autoComplete="off" {...rest} {...shared} />;
}
