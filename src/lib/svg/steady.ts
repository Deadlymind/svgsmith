/**
 * Looks after an outline that SVGO has written anew.
 *
 * An arc is written with its radius and its two ends, not with its centre. When the ends of a half circle are a
 * full diameter apart, the last digit decides where the centre goes: with a radius of 8.106 and ends 16.21 apart
 * it stands 0.127 beside the middle, and the whole circle with it. SVGO rounds each number by itself and does not
 * notice. Here the height of every such arc is compared with the outline it had before, and the radius gets the
 * few digits that bring it back.
 *
 * An outline that ended exactly where it began can miss its start by the last digit. The Z then draws a line of no
 * length to speak of, but a thick stroke gets a corner there that stands out like a flag.
 *
 * And now and then a piece is lost: a circle whose two ends round to the same place is no arc any more. So all
 * outlines are measured before and after.
 */
import { apply, IDENTITY, type Matrix, type Point, scaleOf } from "./matrix";
import { arcToCubics, parsePath, printPath, type Segment, turningPoints } from "./path";

/** Half the distance of its ends, in radii. Above this the height of an arc hangs on the last digits. */
const LONG = 0.9;

type Curve = { from: Point; to: Point; c1: Point; c2: Point };

/** The outlines as curves, so that there is only one kind of piece to cut and to measure. */
function curvesOf(segments: readonly Segment[], matrix: Matrix): Curve[][] {
  const found: Curve[][] = [[]];
  let [pen, start]: Point[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  const add = (c1: Point, c2: Point, to: Point) => {
    const [a, b, c, e] = [pen, c1, c2, to].map(({ x, y }) => apply(matrix, x, y));
    found[found.length - 1].push({ from: a, c1: b, c2: c, to: e });
    pen = to;
  };
  for (const one of segments) {
    const to = { x: one.x, y: one.y };
    if (one.kind === "M") {
      pen = start = to;
      found.push([]);
    }
    else if (one.kind === "L") add(pen, to, to);
    else if (one.kind === "Z") add(pen, start, start);
    else if (one.kind === "C") add({ x: one.x1, y: one.y1 }, { x: one.x2, y: one.y2 }, to);
    else if (one.kind === "Q") {
      const third = (end: Point): Point => ({ x: end.x + ((one.x1 - end.x) * 2) / 3, y: end.y + ((one.y1 - end.y) * 2) / 3 });
      add(third(pen), third(to), to);
    } else for (const [c1, c2, end] of arcToCubics(pen, one)) add(c1, c2, end);
  }
  return found;
}

type Measured = { left: number; top: number; right: number; bottom: number; area: number; length: number };

/** The room an outline takes, the area it encloses and roughly how long it is. */
function measure(curves: readonly Curve[]): Measured {
  const all = { left: Number.POSITIVE_INFINITY, top: Number.POSITIVE_INFINITY, right: Number.NEGATIVE_INFINITY, bottom: Number.NEGATIVE_INFINITY, area: 0, length: 0 };
  for (const { from, c1, c2, to } of curves) {
    const xs = [from.x, to.x, ...turningPoints(from.x, c1.x, c2.x, to.x)];
    const ys = [from.y, to.y, ...turningPoints(from.y, c1.y, c2.y, to.y)];
    all.left = Math.min(all.left, ...xs);
    all.right = Math.max(all.right, ...xs);
    all.top = Math.min(all.top, ...ys);
    all.bottom = Math.max(all.bottom, ...ys);
    all.length += Math.hypot(c1.x - from.x, c1.y - from.y) + Math.hypot(c2.x - c1.x, c2.y - c1.y) + Math.hypot(to.x - c2.x, to.y - c2.y);
    // The area under a cubic curve is a polynomial of the fifth degree, which three places give exactly.
    for (const [t, weight] of [[0.1127016653792583, 5 / 18], [0.5, 8 / 18], [0.8872983346207417, 5 / 18]]) {
      const u = 1 - t;
      const at = (a: number, b: number, c: number, d: number) => u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * d;
      const slope = (a: number, b: number, c: number, d: number) => 3 * (u * u * (b - a) + 2 * u * t * (c - b) + t * t * (d - c));
      all.area += (weight / 2) * (at(from.x, c1.x, c2.x, to.x) * slope(from.y, c1.y, c2.y, to.y) - at(from.y, c1.y, c2.y, to.y) * slope(from.x, c1.x, c2.x, to.x));
    }
  }
  const [first, last] = [curves[0]?.from, curves[curves.length - 1]?.to];
  if (first && last) all.area += (last.x * first.y - last.y * first.x) / 2;
  return all;
}

/** SVGO may be off by a few steps of the last digit or a hair of the outline, but not lose one or bend it the other way. */
function alike(before: readonly Curve[][], after: readonly Curve[][], unit: number): boolean {
  const sizeOf = ({ left, right, top, bottom }: Measured) => Math.max(right - left, bottom - top);
  const big = (all: readonly Curve[][]) => all.map(measure).filter((one) => sizeOf(one) > unit * 8);
  const [one, two] = [big(before), big(after)];
  if (one.length !== two.length) return false;
  return one.every((a, index) => {
    const b = two[index];
    const far = unit * 4 + sizeOf(a) / 250;
    return (["left", "top", "right", "bottom"] as const).every((side) => Math.abs(a[side] - b[side]) <= far) && Math.abs(a.area - b.area) <= far * Math.max(a.length, b.length);
  });
}

/** Where a ray from `at` in the direction `along` (as long as one unit) crosses the curves: the crossing nearest to `wanted`. */
function crossing(curves: readonly Curve[], at: Point, along: Point, wanted: number): number | null {
  let best: number | null = null;
  // Across the ray and along it, both counted from its beginning.
  const across = (p: Point) => (p.x - at.x) * along.y - (p.y - at.y) * along.x;
  const ahead = (p: Point) => ((p.x - at.x) * along.x + (p.y - at.y) * along.y) / (along.x ** 2 + along.y ** 2);
  for (const { from, c1, c2, to } of curves) {
    const [a, b, c, d] = [across(from), across(c1), across(c2), across(to)];
    if ((a > 0 && b > 0 && c > 0 && d > 0) || (a < 0 && b < 0 && c < 0 && d < 0)) continue;
    const [e, f, g, h] = [ahead(from), ahead(c1), ahead(c2), ahead(to)];
    if (Math.max(e, f, g, h) < wanted * 0.6 || Math.min(e, f, g, h) > wanted * 1.4) continue;
    const mix = (p: number, q: number, r: number, s: number, t: number) => (1 - t) ** 3 * p + 3 * (1 - t) ** 2 * t * q + 3 * (1 - t) * t * t * r + t ** 3 * s;
    const parts = 24;
    let [low, side] = [0, a];
    for (let step = 1; step <= parts; step += 1) {
      const now = mix(a, b, c, d, step / parts);
      if (side === 0 || side * now < 0 || (step === parts && now === 0)) {
        let [from, until] = [low, step / parts];
        if (side === 0) until = low;
        for (let round = 0; round < 40 && until > from; round += 1) {
          const middle = (from + until) / 2;
          if (side * mix(a, b, c, d, middle) > 0) from = middle;
          else until = middle;
        }
        const height = mix(e, f, g, h, until);
        if (best === null || Math.abs(height - wanted) < Math.abs(best - wanted)) best = height;
      }
      [low, side] = [step / parts, now];
    }
  }
  return best;
}

type Turned = { across: number; ahead: number };

/** An arc seen on its own unit circle: where its ends are, and how high it stands over the line between them. */
function readArc(pen: Point, arc: Segment): { half: number; middle: Point; up: Point } | null {
  if (!(arc.rx > 0 && arc.ry > 0)) return null;
  const angle = (arc.rotation * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const flat = (x: number, y: number): Turned => ({ across: (cos * x + sin * y) / arc.rx, ahead: (cos * y - sin * x) / arc.ry });
  const chord = flat(arc.x - pen.x, arc.y - pen.y);
  const long = Math.hypot(chord.across, chord.ahead);
  if (long === 0) return null;
  // With a positive sweep the arc leaves its chord to the right hand, seen with y pointing down that is upwards.
  const side = arc.sweep ? 1 : -1;
  const [u, v] = [(side * chord.ahead) / long, (-side * chord.across) / long];
  return {
    half: long / 2,
    middle: { x: (pen.x + arc.x) / 2, y: (pen.y + arc.y) / 2 },
    up: { x: cos * u * arc.rx - sin * v * arc.ry, y: sin * u * arc.rx + cos * v * arc.ry },
  };
}

/** Height over the chord for radii that are `scale` times as large, in units of the radii as they were. */
function heightAt(half: number, scale: number, large: boolean): number {
  if (scale <= half) return half;
  const offset = Math.sqrt(scale * scale - half * half);
  return large ? scale + offset : scale - offset;
}

const short = (value: number, digits: number): string => String(Number(value.toFixed(digits))).replace(/^0\./, ".");

const RADII = /^([aA]?[\s,]*)((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)[\s,]*(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i;

/** Exchanges the two radii at the beginning of a piece and leaves everything else as it was written. */
function withRadii(raw: string, rx: string, ry: string): string {
  const found = RADII.exec(raw);
  if (!found) return raw;
  const rest = raw.slice(found[0].length);
  const apart = (before: string, after: string) => (/^\d/.test(after) || (after.startsWith(".") && !before.includes(".")) ? " " : "");
  return `${found[1]}${rx}${apart(rx, ry)}${ry}${apart(ry, rest)}${rest}`;
}

function steadyArcs(curves: readonly Curve[], after: string, digits: number): string {
  if (!/a/i.test(after)) return after;
  const { segments } = parsePath(after);
  const fine = 1.5 * 10 ** -digits;
  let [changed, out] = [false, ""];
  let pen: Point = { x: 0, y: 0 };
  for (const one of segments) {
    let raw = one.raw ?? "";
    const arc = one.kind === "A" ? readArc(pen, one) : null;
    if (arc && arc.half > LONG && arc.half < 1) {
      const now = heightAt(arc.half, 1, one.large);
      const wanted = crossing(curves, arc.middle, arc.up, now);
      const size = Math.min(one.rx, one.ry);
      if (wanted !== null && Math.abs(wanted - now) * size > fine) {
        // The radius of a circle through both ends and that height. It cannot be smaller than half the chord.
        const exact = one.large === wanted >= arc.half ? (arc.half ** 2 + wanted ** 2) / (2 * wanted) : arc.half;
        let best = { off: Math.abs(wanted - now), rx: "", ry: "" };
        for (let more = 0; more <= 2 && best.off * size > fine; more += 1) {
          for (const nudge of [0, -1]) {
            const step = 10 ** -(digits + more);
            const [rx, ry] = [one.rx * exact, one.ry * exact].map((value) => (nudge ? Math.floor(value / step + 1e-9) * step : value));
            const text = [short(rx, digits + more), short(ry, digits + more)];
            const scale = Number(text[0]) / one.rx;
            const off = Math.abs(heightAt(arc.half, scale, one.large) - wanted);
            if (off < best.off * 0.7) best = { off, rx: text[0], ry: text[1] };
          }
        }
        if (best.rx && Number(best.rx) > 0 && Number(best.ry) > 0) {
          raw = withRadii(raw, best.rx, best.ry);
          changed = true;
        }
      }
    }
    out += raw;
    pen = { x: one.x, y: one.y };
  }
  return changed ? out : after;
}

/** The last pieces of all outlines that miss their start by a hair, with the place where they should end. */
function gapsIn(segments: readonly Segment[], unit: number): [index: number, start: Point][] {
  const found: [number, Point][] = [];
  let start: Point = { x: 0, y: 0 };
  segments.forEach((one, index) => {
    if (one.kind === "M") start = { x: one.x, y: one.y };
    const last = segments[index - 1];
    if (one.kind !== "Z" || !last || last.kind === "M" || last.kind === "Z") return;
    const off = Math.max(Math.abs(last.x - start.x), Math.abs(last.y - start.y));
    if (off > unit / 50 && off <= unit * 3) found.push([index - 1, start]);
  });
  return found;
}

/**
 * `after` is `before` as SVGO wrote it with `digits` decimals. `matrix` leads from the coordinates of the one to
 * those of the other when a transformation has been written into the path. Null when it is another drawing.
 */
export function steady(before: string, after: string, digits: number, matrix: Matrix = IDENTITY): string | null {
  const unit = 10 ** -digits;
  const [old, now] = [parsePath(before), parsePath(after)];
  // A browser draws a path up to its first mistake, and SVGO reads it the same way.
  if (!now.ok) return null;
  const outlines = curvesOf(old.segments, matrix);
  const gaps = gapsIn(now.segments, unit);
  let d = after;
  if (gaps.length && !gapsIn(old.segments, unit / (scaleOf(matrix) || 1)).length) {
    const next = [...now.segments];
    for (const [index, { x, y }] of gaps) next[index] = { ...next[index], x, y, raw: null };
    d = printPath(next, digits);
  }
  d = steadyArcs(outlines.flat(), d, digits);
  return alike(outlines, curvesOf(parsePath(d).segments, IDENTITY), unit) ? d : null;
}

/** The same path with rounded numbers, and nothing else done to it. */
export function rounded(d: string, digits: number): string {
  const { segments, ok } = parsePath(d);
  const short = ok ? printPath(segments.map((one) => ({ ...one, raw: null })), digits).replace(/(?<![\d.])0\./g, ".") : d;
  return short.length < d.length && alike(curvesOf(segments, IDENTITY), curvesOf(parsePath(short).segments, IDENTITY), 10 ** -digits) ? short : d;
}
