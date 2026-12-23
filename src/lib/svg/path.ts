/**
 * Path data as something that can be edited. Every piece remembers how it was written, so that moving one
 * point rewrites the numbers of that point and leaves all the others as they were.
 */
import { apply, type Matrix, type Point } from "./matrix";
import { num } from "./parse";

export type Kind = "M" | "L" | "C" | "Q" | "A" | "Z";

type Shape = {
  kind: Kind;
  /** Where the piece ends, in absolute coordinates like everything else here. */
  x: number;
  y: number;
  /** The first control point of a C, the only one of a Q. */
  x1: number;
  y1: number;
  /** The second control point of a C. */
  x2: number;
  y2: number;
  rx: number;
  ry: number;
  rotation: number;
  large: boolean;
  sweep: boolean;
};

export type Segment = Shape & {
  /** The command as it was written, which also says whether its numbers are relative. */
  letter: string;
  /** The exact text of this piece, or null once it has to be written anew. */
  raw: string | null;
  /** Whether that text begins with the letter. Repeated commands leave it out. */
  lettered: boolean;
  /** Where the pen stood and where a smooth curve took its first control point from, when it was read. */
  was: { x: number; y: number; cx: number; cy: number };
};

const COUNT: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const blank = { x1: 0, y1: 0, x2: 0, y2: 0, rx: 0, ry: 0, rotation: 0, large: false, sweep: false };

const isDigit = (char: string | undefined) => char !== undefined && char >= "0" && char <= "9";
const isGap = (char: string | undefined) => char === " " || char === "," || char === "\n" || char === "\t" || char === "\r" || char === "\f";

/** Reads path data up to its first mistake, which is what browsers do too. `ok` is false when there was one. */
export function parsePath(d: string): { segments: Segment[]; ok: boolean } {
  const segments: Segment[] = [];
  let at = 0;
  const skip = () => {
    while (isGap(d[at])) at += 1;
  };
  const readNumber = (): number | null => {
    skip();
    const start = at;
    if (d[at] === "+" || d[at] === "-") at += 1;
    const digits = at;
    while (isDigit(d[at])) at += 1;
    let count = at - digits;
    if (d[at] === ".") {
      at += 1;
      const decimals = at;
      while (isDigit(d[at])) at += 1;
      count += at - decimals;
    }
    if (!count) {
      at = start;
      return null;
    }
    if ((d[at] === "e" || d[at] === "E") && (isDigit(d[at + 1]) || ((d[at + 1] === "+" || d[at + 1] === "-") && isDigit(d[at + 2])))) {
      at += 2;
      while (isDigit(d[at])) at += 1;
    }
    return Number(d.slice(start, at));
  };
  const readFlag = (): number | null => {
    skip();
    if (d[at] !== "0" && d[at] !== "1") return null;
    at += 1;
    return d[at - 1] === "1" ? 1 : 0;
  };

  let pen = { x: 0, y: 0 };
  let start = { x: 0, y: 0 };
  let last: Segment | null = null;
  let letter = "";
  skip();
  let from = 0;
  while (at < d.length) {
    let lettered = false;
    if (/[a-z]/i.test(d[at])) {
      letter = d[at];
      lettered = true;
      at += 1;
    } else if (!letter || letter === "z" || letter === "Z") return { segments, ok: false };
    // The pairs after a moveto are linetos.
    else if (letter === "M") letter = "L";
    else if (letter === "m") letter = "l";
    const command = letter.toUpperCase();
    const count = COUNT[command];
    if (count === undefined || (!segments.length && command !== "M")) return { segments, ok: false };
    const n: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const value = command === "A" && (i === 3 || i === 4) ? readFlag() : readNumber();
      if (value === null) return { segments, ok: false };
      n.push(value);
    }
    const relative = letter !== command;
    const [ox, oy] = relative ? [pen.x, pen.y] : [0, 0];
    const mirrored = (kind: Kind) => (last?.kind === kind ? { x: 2 * pen.x - (kind === "C" ? last.x2 : last.x1), y: 2 * pen.y - (kind === "C" ? last.y2 : last.y1) } : { x: pen.x, y: pen.y });
    let shape: Shape;
    switch (command) {
      case "M":
        shape = { ...blank, kind: "M", x: n[0] + ox, y: n[1] + oy };
        break;
      case "L":
        shape = { ...blank, kind: "L", x: n[0] + ox, y: n[1] + oy };
        break;
      case "H":
        shape = { ...blank, kind: "L", x: n[0] + ox, y: pen.y };
        break;
      case "V":
        shape = { ...blank, kind: "L", x: pen.x, y: n[0] + oy };
        break;
      case "C":
        shape = { ...blank, kind: "C", x1: n[0] + ox, y1: n[1] + oy, x2: n[2] + ox, y2: n[3] + oy, x: n[4] + ox, y: n[5] + oy };
        break;
      case "S": {
        const first = mirrored("C");
        shape = { ...blank, kind: "C", x1: first.x, y1: first.y, x2: n[0] + ox, y2: n[1] + oy, x: n[2] + ox, y: n[3] + oy };
        break;
      }
      case "Q":
        shape = { ...blank, kind: "Q", x1: n[0] + ox, y1: n[1] + oy, x: n[2] + ox, y: n[3] + oy };
        break;
      case "T": {
        const first = mirrored("Q");
        shape = { ...blank, kind: "Q", x1: first.x, y1: first.y, x: n[0] + ox, y: n[1] + oy };
        break;
      }
      case "A":
        shape = { ...blank, kind: "A", rx: Math.abs(n[0]), ry: Math.abs(n[1]), rotation: n[2], large: n[3] === 1, sweep: n[4] === 1, x: n[5] + ox, y: n[6] + oy };
        break;
      default:
        shape = { ...blank, kind: "Z", x: start.x, y: start.y };
    }
    const smooth = command === "S" ? mirrored("C") : command === "T" ? mirrored("Q") : { x: 0, y: 0 };
    const segment: Segment = { ...shape, letter, lettered, raw: d.slice(from, at), was: { x: pen.x, y: pen.y, cx: smooth.x, cy: smooth.y } };
    segments.push(segment);
    pen = { x: shape.x, y: shape.y };
    if (shape.kind === "M") start = pen;
    last = segment;
    from = at;
    skip();
  }
  // Blanks at the end belong to the last piece.
  if (last && from < d.length) last.raw = (last.raw ?? "") + d.slice(from);
  return { segments, ok: segments.length > 0 };
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-7;

/** How many decimals the numbers of a path are written with at most. */
export function decimalsOf(d: string): number {
  let most = 0;
  for (const [, decimals] of d.matchAll(/\.(\d+)/g)) most = Math.max(most, decimals.length);
  return Math.min(most, 8);
}

/** Numbers one after the other, with a blank only where they would run together. */
function join(values: readonly string[]): string {
  let out = "";
  for (const value of values) out += out && !value.startsWith("-") ? ` ${value}` : value;
  return out;
}

/** Writes the path again. Pieces that did not change come out letter by letter as they were read. */
export function printPath(segments: readonly Segment[], digits: number): string {
  let out = "";
  let pen = { x: 0, y: 0 };
  let start = { x: 0, y: 0 };
  let previous: Segment | null = null;
  /** The command a number without a letter would belong to now, and whether the text before it is untouched. */
  let running = "";
  let same = true;
  const n = (value: number) => num(value, digits);
  for (const one of segments) {
    const upper = one.letter.toUpperCase();
    const relative = one.letter !== upper;
    const mirror =
      upper === "S"
        ? previous?.kind === "C"
          ? { x: 2 * pen.x - previous.x2, y: 2 * pen.y - previous.y2 }
          : pen
        : previous?.kind === "Q"
          ? { x: 2 * pen.x - previous.x1, y: 2 * pen.y - previous.y1 }
          : pen;
    const smooth = (upper === "S" || upper === "T") && near(mirror.x, one.x1) && near(mirror.y, one.y1);
    const moved = !near(pen.x, one.was.x) || !near(pen.y, one.was.y);
    const kept =
      one.raw !== null &&
      !(relative && moved) &&
      !(upper === "H" && !near(pen.y, one.y)) &&
      !(upper === "V" && !near(pen.x, one.x)) &&
      !((upper === "S" || upper === "T") && !smooth) &&
      (one.lettered || running === one.letter);
    if (kept) {
      // ".5" may follow "1.5" without a blank, but not the 2 that has taken its place.
      out += !same && !one.lettered && /^[.\d]/.test(one.raw ?? "") ? ` ${one.raw}` : one.raw;
      running = one.letter === "M" ? "L" : one.letter === "m" ? "l" : one.letter;
    } else {
      const [ox, oy] = relative ? [pen.x, pen.y] : [0, 0];
      const pick = (command: string, ...values: string[]) => {
        const letter = relative ? command.toLowerCase() : command;
        const body = join(values);
        out += letter === running && command !== "Z" ? (body.startsWith("-") ? body : ` ${body}`) : letter + body;
        running = letter === "M" ? "L" : letter === "m" ? "l" : letter;
      };
      const end = [n(one.x - ox), n(one.y - oy)];
      if (one.kind === "M") pick("M", ...end);
      else if (one.kind === "Z") pick("Z");
      else if (one.kind === "L") {
        if (upper === "H" && near(pen.y, one.y)) pick("H", end[0]);
        else if (upper === "V" && near(pen.x, one.x)) pick("V", end[1]);
        else pick("L", ...end);
      } else if (one.kind === "C") {
        const second = [n(one.x2 - ox), n(one.y2 - oy)];
        if (upper === "S" && smooth) pick("S", ...second, ...end);
        else pick("C", n(one.x1 - ox), n(one.y1 - oy), ...second, ...end);
      } else if (one.kind === "Q") {
        if (upper === "T" && smooth) pick("T", ...end);
        else pick("Q", n(one.x1 - ox), n(one.y1 - oy), ...end);
      } else pick("A", n(one.rx), n(one.ry), n(one.rotation), one.large ? "1" : "0", one.sweep ? "1" : "0", ...end);
    }
    pen = { x: one.x, y: one.y };
    if (one.kind === "M") start = pen;
    if (one.kind === "Z") pen = start;
    previous = one;
    same = kept;
  }
  return out;
}

const written = (segment: Segment, change: Partial<Shape>): Segment => ({ ...segment, ...change, raw: null });

// ---------------------------------------------------------------------------------------------
// The path as points

export type Node = Point & {
  /** The pieces that end here: one, and the moveto as well where a closed outline meets its start. */
  ends: number[];
  /** Control points, with the piece they belong to. An arc has none. */
  into: (Point & { segment: number }) | null;
  out: (Point & { segment: number }) | null;
};

export type Outline = { nodes: Node[]; closed: boolean };

/** Groups the pieces of a path into its outlines and their points. */
export function outlines(segments: readonly Segment[]): Outline[] {
  const found: Outline[] = [];
  let current: Outline | null = null;
  segments.forEach((one, index) => {
    if (one.kind === "M") {
      current = { nodes: [{ x: one.x, y: one.y, ends: [index], into: null, out: null }], closed: false };
      found.push(current);
      return;
    }
    // Drawing on after a Z starts a new outline at the same place.
    if (!current || (current.closed && one.kind !== "Z")) {
      const start = current?.nodes[0] ?? { x: 0, y: 0 };
      current = { nodes: [{ x: start.x, y: start.y, ends: [], into: null, out: null }], closed: false };
      found.push(current);
    }
    if (one.kind === "Z") {
      current.closed = true;
      const [first, last] = [current.nodes[0], current.nodes[current.nodes.length - 1]];
      if (current.nodes.length > 1 && Math.abs(first.x - last.x) < 1e-6 && Math.abs(first.y - last.y) < 1e-6) {
        first.ends.push(...last.ends);
        first.into = last.into;
        current.nodes.pop();
      }
      return;
    }
    const before = current.nodes[current.nodes.length - 1];
    const into = one.kind === "C" ? { x: one.x2, y: one.y2, segment: index } : one.kind === "Q" ? { x: one.x1, y: one.y1, segment: index } : null;
    if (one.kind === "C" || one.kind === "Q") before.out = { x: one.x1, y: one.y1, segment: index };
    current.nodes.push({ x: one.x, y: one.y, ends: [index], into, out: null });
  });
  return found;
}

export type NodeRef = { outline: number; node: number };
export type Handle = "into" | "out";

const nodeAt = (segments: readonly Segment[], ref: NodeRef): Node | undefined => outlines(segments)[ref.outline]?.nodes[ref.node];

/** Moves a point and takes its two handles along, so the curve keeps its shape around it. */
export function moveNode(segments: readonly Segment[], ref: NodeRef, x: number, y: number): Segment[] {
  const node = nodeAt(segments, ref);
  if (!node) return [...segments];
  const [dx, dy] = [x - node.x, y - node.y];
  const next = [...segments];
  for (const index of node.ends) next[index] = written(next[index], { x, y });
  if (node.into && next[node.into.segment].kind === "C") next[node.into.segment] = written(next[node.into.segment], { x2: node.into.x + dx, y2: node.into.y + dy });
  if (node.out && next[node.out.segment].kind === "C") next[node.out.segment] = written(next[node.out.segment], { x1: node.out.x + dx, y1: node.out.y + dy });
  return settle(next);
}

/** Two handles in one line through the point: the outline runs smoothly there. */
export function isSmooth(node: Node): boolean {
  if (!node.into || !node.out) return false;
  const [ax, ay, bx, by] = [node.x - node.into.x, node.y - node.into.y, node.out.x - node.x, node.out.y - node.y];
  const [a, b] = [Math.hypot(ax, ay), Math.hypot(bx, by)];
  return a > 1e-9 && b > 1e-9 && (ax * bx + ay * by) / (a * b) > 0.9995;
}

/** Moves a control point. At a smooth point the other handle turns with it, unless `free` breaks them apart. */
export function moveHandle(segments: readonly Segment[], ref: NodeRef, handle: Handle, x: number, y: number, free = false): Segment[] {
  const node = nodeAt(segments, ref);
  const moved = node?.[handle];
  if (!node || !moved) return [...segments];
  const next = [...segments];
  const set = (which: Handle, px: number, py: number) => {
    const part = node[which];
    if (!part) return;
    const second = which === "into" && next[part.segment].kind === "C";
    next[part.segment] = written(next[part.segment], second ? { x2: px, y2: py } : { x1: px, y1: py });
  };
  set(handle, x, y);
  const other = handle === "into" ? node.out : node.into;
  // The one control point of a Q belongs to both of its ends, so it cannot turn with anything.
  if (!free && other && isSmooth(node) && next[other.segment].kind === "C") {
    const length = Math.hypot(other.x - node.x, other.y - node.y);
    const reach = Math.hypot(x - node.x, y - node.y);
    if (reach > 1e-9) set(handle === "into" ? "out" : "into", node.x - ((x - node.x) / reach) * length, node.y - ((y - node.y) / reach) * length);
  }
  return settle(next);
}

/** After an edit a closing Z and the pieces after it have to know where their outline begins now. */
function settle(segments: Segment[]): Segment[] {
  let start = { x: 0, y: 0 };
  return segments.map((one) => {
    if (one.kind === "M") start = { x: one.x, y: one.y };
    return one.kind === "Z" && (one.x !== start.x || one.y !== start.y) ? { ...one, x: start.x, y: start.y } : one;
  });
}

const fresh = (shape: Partial<Shape> & { kind: Kind; x: number; y: number }): Segment => ({ ...blank, ...shape, letter: shape.kind, lettered: true, raw: null, was: { x: Number.NaN, y: Number.NaN, cx: 0, cy: 0 } });

/** Takes a point out and joins its neighbours. Null when nothing would be left of the whole path. */
export function removeNode(segments: readonly Segment[], ref: NodeRef): Segment[] | null {
  const all = outlines(segments);
  const outline = all[ref.outline];
  const node = outline?.nodes[ref.node];
  if (!node) return [...segments];
  const first = Math.min(...outline.nodes.flatMap((one) => one.ends));
  // The pieces of this outline, from its moveto to its Z.
  let last = Math.max(first, ...outline.nodes.flatMap((one) => one.ends));
  if (segments[last + 1]?.kind === "Z") last += 1;
  const before = segments.slice(0, first);
  const after = segments.slice(last + 1);
  // Two points still make a line, one makes nothing.
  if (outline.nodes.length <= 2) return before.length + after.length ? settle([...before, ...after]) : null;

  const count = outline.nodes.length;
  const kept = outline.nodes.filter((_, index) => index !== ref.node);
  /** The piece that leads from one point to the next, as it was. */
  const leading = (index: number): Segment | null => {
    const to = outline.nodes[(index + 1) % count];
    const own = to.ends.map((end) => segments[end]).find((one) => one.kind !== "M");
    return own ?? null;
  };
  const pieces: Segment[] = [ref.node > 0 && segments[first].kind === "M" ? segments[first] : fresh({ kind: "M", x: kept[0].x, y: kept[0].y })];
  const steps = outline.closed ? count : count - 1;
  for (let step = 0; step < steps; step += 1) {
    // Going round from the point the new outline starts with.
    const index = ref.node === 0 ? (step + 1) % count : step;
    const next = (index + 1) % count;
    if (index === ref.node || (!outline.closed && index === count - 1)) continue;
    if (next !== ref.node) {
      const piece = leading(index);
      if (piece) pieces.push(piece);
      continue;
    }
    // Over the gap: the handle that left the point before and the one that reached the point after.
    const beyond = (next + 1) % count;
    if (!outline.closed && next === count - 1) continue;
    const [one, two] = [leading(index), leading(next)];
    const [from, to] = [outline.nodes[index], outline.nodes[beyond]];
    if (!one && !two) continue;
    if (one?.kind === "C" || two?.kind === "C" || one?.kind === "Q" || two?.kind === "Q") {
      const out = from.out ?? from;
      const into = to.into ?? to;
      pieces.push(fresh({ kind: "C", x1: out.x, y1: out.y, x2: into.x, y2: into.y, x: to.x, y: to.y }));
    } else pieces.push(fresh({ kind: "L", x: to.x, y: to.y }));
  }
  if (outline.closed) {
    // The way back to the start is drawn by the Z when it is straight.
    const end = pieces[pieces.length - 1];
    if (end.kind === "L" && pieces.length > 2 && near(end.x, kept[0].x) && near(end.y, kept[0].y)) pieces.pop();
    pieces.push({ ...segments[last], x: kept[0].x, y: kept[0].y });
  }
  return settle([...before, ...pieces, ...after]);
}

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Adds a point halfway along the piece that follows a point, without changing the outline. */
export function splitAfter(segments: readonly Segment[], ref: NodeRef): Segment[] {
  const outline = outlines(segments)[ref.outline];
  const node = outline?.nodes[ref.node];
  if (!node) return [...segments];
  const last = ref.node === outline.nodes.length - 1;
  if (last && !outline.closed) return [...segments];
  const target = outline.nodes[(ref.node + 1) % outline.nodes.length];
  const index = target.ends.find((end) => segments[end].kind !== "M" && (!last || end > Math.max(...node.ends)));
  const next = [...segments];
  if (index === undefined) {
    // The straight way back that only the Z draws.
    const close = segments.findIndex((one, at) => one.kind === "Z" && at > Math.max(...node.ends));
    next.splice(close, 0, fresh({ kind: "L", ...middle(node, target) }));
    return settle(next);
  }
  const piece = segments[index];
  const parts: Segment[] = [];
  if (piece.kind === "L") parts.push(fresh({ kind: "L", ...middle(node, piece) }), fresh({ kind: "L", x: piece.x, y: piece.y }));
  else if (piece.kind === "Q") {
    const [a, b] = [middle(node, { x: piece.x1, y: piece.y1 }), middle({ x: piece.x1, y: piece.y1 }, piece)];
    const half = middle(a, b);
    parts.push(fresh({ kind: "Q", x1: a.x, y1: a.y, ...half }), fresh({ kind: "Q", x1: b.x, y1: b.y, x: piece.x, y: piece.y }));
  } else if (piece.kind === "A") parts.push(...cutArc(node, piece));
  else {
    const [c1, c2] = [{ x: piece.x1, y: piece.y1 }, { x: piece.x2, y: piece.y2 }];
    const [a, m, b] = [middle(node, c1), middle(c1, c2), middle(c2, piece)];
    const [c, d] = [middle(a, m), middle(m, b)];
    parts.push(fresh({ kind: "C", x1: a.x, y1: a.y, x2: c.x, y2: c.y, ...middle(c, d) }), fresh({ kind: "C", x1: d.x, y1: d.y, x2: b.x, y2: b.y, x: piece.x, y: piece.y }));
  }
  next.splice(index, 1, ...parts);
  return settle(next);
}

type Turn = { cx: number; cy: number; rx: number; ry: number; cos: number; sin: number; first: number; sweep: number };

/** The ellipse an arc is a part of, where on it the arc begins and how far it goes. Null for an arc that is a straight line. */
function turnOf(from: Point, arc: Shape): Turn | null {
  let { rx, ry } = arc;
  if (rx < 1e-9 || ry < 1e-9) return null;
  // The way from the end points to the centre, as the SVG specification describes it (appendix B.2.4).
  const phi = (arc.rotation * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const [dx, dy] = [(from.x - arc.x) / 2, (from.y - arc.y) / 2];
  const [px, py] = [cos * dx + sin * dy, -sin * dx + cos * dy];
  const over = (px * px) / (rx * rx) + (py * py) / (ry * ry);
  if (over > 1) {
    rx *= Math.sqrt(over);
    ry *= Math.sqrt(over);
  }
  const base = rx * rx * py * py + ry * ry * px * px;
  const factor = (arc.large === arc.sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - base) / base));
  const [qx, qy] = [(factor * rx * py) / ry, (-factor * ry * px) / rx];
  const [cx, cy] = [cos * qx - sin * qy + (from.x + arc.x) / 2, sin * qx + cos * qy + (from.y + arc.y) / 2];
  const first = Math.atan2((py - qy) / ry, (px - qx) / rx);
  let sweep = Math.atan2((-py - qy) / ry, (-px - qx) / rx) - first;
  if (arc.sweep && sweep < 0) sweep += 2 * Math.PI;
  if (!arc.sweep && sweep > 0) sweep -= 2 * Math.PI;
  return { cx, cy, rx, ry, cos, sin, first, sweep };
}

const onTurn = ({ cx, cy, rx, ry, cos, sin }: Turn, x: number, y: number): Point => ({ x: cos * rx * x - sin * ry * y + cx, y: sin * rx * x + cos * ry * y + cy });

/** An arc as curves of at most a quarter turn each: two control points and the end. */
export function arcToCubics(from: Point, arc: Shape): [Point, Point, Point][] {
  const end = { x: arc.x, y: arc.y };
  if (near(from.x, end.x) && near(from.y, end.y)) return [];
  const turn = turnOf(from, arc);
  if (!turn) return [[from, end, end]];
  const { first, sweep } = turn;
  const count = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-6));
  const step = sweep / count;
  const k = (4 / 3) * Math.tan(step / 4);
  return Array.from({ length: count }, (_, index) => {
    const [a, b] = [first + step * index, first + step * (index + 1)];
    return [
      onTurn(turn, Math.cos(a) - k * Math.sin(a), Math.sin(a) + k * Math.cos(a)),
      onTurn(turn, Math.cos(b) + k * Math.sin(b), Math.sin(b) - k * Math.cos(b)),
      index === count - 1 ? end : onTurn(turn, Math.cos(b), Math.sin(b)),
    ] as [Point, Point, Point];
  });
}

/**
 * An arc cut into arcs of the same length. Two are enough unless they come close to half circles: with their ends
 * nearly a diameter apart, the last digit of a number would decide where their middle is.
 */
function cutArc(from: Point, arc: Segment): Segment[] {
  const turn = turnOf(from, arc);
  if (!turn) return [fresh({ kind: "L", ...middle(from, arc) }), fresh({ kind: "L", x: arc.x, y: arc.y })];
  const { rx, ry, first, sweep } = turn;
  const count = Math.abs(sweep) < Math.PI * 1.4 ? 2 : 3;
  return Array.from({ length: count }, (_, index) => {
    const angle = first + (sweep / count) * (index + 1);
    const end = index === count - 1 ? { x: arc.x, y: arc.y } : onTurn(turn, Math.cos(angle), Math.sin(angle));
    return fresh({ kind: "A", rx, ry, rotation: arc.rotation, large: false, sweep: arc.sweep, ...end });
  });
}

/** The same path from lines and cubic curves only, which any transformation can be applied to. */
export function toCubics(segments: readonly Segment[]): { kind: "M" | "L" | "C" | "Z"; points: Point[] }[] {
  const out: { kind: "M" | "L" | "C" | "Z"; points: Point[] }[] = [];
  let pen: Point = { x: 0, y: 0 };
  for (const one of segments) {
    const end = { x: one.x, y: one.y };
    if (one.kind === "Z") out.push({ kind: "Z", points: [] });
    else if (one.kind === "C") out.push({ kind: "C", points: [{ x: one.x1, y: one.y1 }, { x: one.x2, y: one.y2 }, end] });
    else if (one.kind === "Q") {
      const at = (p: Point): Point => ({ x: p.x + (2 / 3) * (one.x1 - p.x), y: p.y + (2 / 3) * (one.y1 - p.y) });
      out.push({ kind: "C", points: [at(pen), at(end), end] });
    } else if (one.kind === "A") for (const points of arcToCubics(pen, one)) out.push({ kind: "C", points });
    else out.push({ kind: one.kind, points: [end] });
    pen = end;
  }
  return out;
}

/** A box that surely holds the whole outline: the control points of a curve lie outside of it, never inside. */
export function cubicBox(d: string): { left: number; top: number; right: number; bottom: number } | null {
  const box = { left: Number.POSITIVE_INFINITY, top: Number.POSITIVE_INFINITY, right: Number.NEGATIVE_INFINITY, bottom: Number.NEGATIVE_INFINITY };
  for (const { points } of toCubics(parsePath(d).segments)) {
    for (const { x, y } of points) {
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
    }
  }
  return box.right >= box.left ? box : null;
}

/** The same path without the smooth curves that take their first control point from the curve before them. */
export function longhand(d: string): string {
  if (!/[st]/i.test(d)) return d;
  const { segments } = parsePath(d);
  const full: Record<string, string> = { s: "c", S: "C", t: "q", T: "Q" };
  return printPath(segments.map((one) => (full[one.letter] ? { ...one, letter: full[one.letter], lettered: true, raw: null } : one)), 10);
}

/** The outline after a transformation that turns, mirrors or moves it but keeps its size. Null for any other. */
export function turned(d: string, m: Matrix, digits: number): string | null {
  const { segments, ok } = parsePath(d);
  const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  if (!ok || !same(Math.hypot(m[0], m[1]), 1) || !same(Math.hypot(m[2], m[3]), 1) || !same(m[0] * m[2] + m[1] * m[3], 0)) return null;
  const mirrored = m[0] * m[3] - m[1] * m[2] < 0;
  const next = segments.map((one): Segment => {
    const [end, first, second] = [apply(m, one.x, one.y), apply(m, one.x1, one.y1), apply(m, one.x2, one.y2)];
    const angle = (one.rotation * Math.PI) / 180;
    const axis = [m[0] * Math.cos(angle) + m[2] * Math.sin(angle), m[1] * Math.cos(angle) + m[3] * Math.sin(angle)];
    return { ...one, ...end, x1: first.x, y1: first.y, x2: second.x, y2: second.y, rotation: one.rx === one.ry ? 0 : (Math.atan2(axis[1], axis[0]) * 180) / Math.PI, sweep: mirrored ? !one.sweep : one.sweep, raw: null };
  });
  return printPath(next, digits);
}

/** Where a cubic curve turns back between its ends, in one direction. */
export function turningPoints(a: number, b: number, c: number, d: number): number[] {
  const [p, q, r] = [d - 3 * c + 3 * b - a, 2 * (c - 2 * b + a), b - a];
  const at = (t: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
  const roots: number[] = [];
  if (Math.abs(p) < 1e-12) {
    if (Math.abs(q) > 1e-12) roots.push(-r / q);
  } else {
    const under = q * q - 4 * p * r;
    if (under >= 0) roots.push((-q + Math.sqrt(under)) / (2 * p), (-q - Math.sqrt(under)) / (2 * p));
  }
  return roots.filter((t) => t > 0 && t < 1).map(at);
}
