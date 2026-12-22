import type { CSSProperties, ReactNode } from "react";

/** A whole sentence in which one value is set apart, wherever the language puts it. */
export function Spotted({ text, value, children }: { text: string; value: string; children: ReactNode }) {
  const at = text.indexOf(value);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      {children}
      {text.slice(at + value.length)}
    </>
  );
}

/** The weight of a file as a figure that is itself heavy or light: bold and wide at `heavy`, thin and narrow at `light`. */
export function weightStyle(bytes: number, light: number, heavy: number): CSSProperties {
  const share = heavy > light ? Math.min(1, Math.max(0, (bytes - light) / (heavy - light))) : 0;
  return { fontWeight: Math.round(400 + 500 * share), fontStretch: `${(75 + 25 * share).toFixed(1)}%` };
}
