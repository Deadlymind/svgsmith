/** An affine transformation as SVG writes it: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];
export type Point = { x: number; y: number };

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** `outer` around `inner`: the point goes through `inner` first. */
export const multiply = (outer: Matrix, inner: Matrix): Matrix => [
  outer[0] * inner[0] + outer[2] * inner[1],
  outer[1] * inner[0] + outer[3] * inner[1],
  outer[0] * inner[2] + outer[2] * inner[3],
  outer[1] * inner[2] + outer[3] * inner[3],
  outer[0] * inner[4] + outer[2] * inner[5] + outer[4],
  outer[1] * inner[4] + outer[3] * inner[5] + outer[5],
];

export const apply = (m: Matrix, x: number, y: number): Point => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

export const determinant = (m: Matrix): number => m[0] * m[3] - m[1] * m[2];

/** How much longer a line gets on average, which is what happens to the width of a stroke. */
export const scaleOf = (m: Matrix): number => Math.sqrt(Math.abs(determinant(m)));

export const isIdentity = (m: Matrix): boolean => m.every((value, index) => Math.abs(value - IDENTITY[index]) < 1e-9);

/** Null for a transformation that flattens everything to a line. */
export function invert(m: Matrix): Matrix | null {
  const det = determinant(m);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}

const STEP = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Reads a transform attribute. Null when it holds something this app does not understand. */
export function parseTransform(text: string | null): Matrix | null {
  if (!text?.trim() || text.trim() === "none") return IDENTITY;
  if (text.replace(STEP, "").replace(/[\s,]+/g, "") !== "") return null;
  let result = IDENTITY;
  for (const [, name, inside] of text.matchAll(STEP)) {
    if (inside.replace(NUMBER, "").replace(/[\s,]+/g, "") !== "") return null;
    const n = (inside.match(NUMBER) ?? []).map(Number);
    let step: Matrix | null = null;
    if (name === "matrix" && n.length === 6) step = [n[0], n[1], n[2], n[3], n[4], n[5]];
    else if (name === "translate" && (n.length === 1 || n.length === 2)) step = [1, 0, 0, 1, n[0], n[1] ?? 0];
    else if (name === "scale" && (n.length === 1 || n.length === 2)) step = [n[0], 0, 0, n[1] ?? n[0], 0, 0];
    else if (name === "rotate" && (n.length === 1 || n.length === 3)) {
      const [cos, sin] = [Math.cos(radians(n[0])), Math.sin(radians(n[0]))];
      const [x, y] = [n[1] ?? 0, n[2] ?? 0];
      step = [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y];
    } else if (name === "skewX" && n.length === 1) step = [1, 0, Math.tan(radians(n[0])), 1, 0, 0];
    else if (name === "skewY" && n.length === 1) step = [1, Math.tan(radians(n[0])), 0, 1, 0, 0];
    if (!step) return null;
    result = multiply(result, step);
  }
  return result;
}
