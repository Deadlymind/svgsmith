/**
 * Whether two pictures look the same.
 *
 * Rounded numbers move an edge by a tenth of a pixel, and the soft pixels along it change a little everywhere. Nobody
 * can see that. A shape that is gone, moved or painted anew must be noticed all the same, however small it is. So
 * every pixel is judged together with the eight around it. The limits were tried on 1,500 icons in both directions.
 */

export type Pixels = {
  /** Pixels that changed noticeably. */
  changed: number;
  /** More than an edge: a whole patch has another colour, or something small is gone. */
  patch: boolean;
  /** Neither of the two shows anything. */
  blank: boolean;
  /** Much of the original is as dark, or nearly all of it as light, as one of the two boards it can lie on. */
  ink: "dark" | "light" | null;
  /** The changed pixels in magenta with a rim of one pixel, so that a single one can be seen. Everything else is see-through. */
  marks: Uint8ClampedArray<ArrayBuffer>;
};

const MARK = [224, 0, 176, 255];
/** How far a channel has to move, out of 255, for a pixel to count on its own. */
const EDGE = 80;
/** Where all its neighbours change as well a whole area has another colour, and there the smallest step counts. */
const AREA = 8;
/** A thin line crossed an even ground and is gone, or came. */
const LINE = 40;
/** The colour is nowhere near it in the other picture. */
const LOST = 100;
/** So many pixels make a patch, and so many of the lost ones that touch each other. */
const PATCH = 32;
const SMALL = 6;

/** Colours multiplied by their alpha, so that invisible pixels never count as a difference. */
function solid(data: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    for (let c = 0; c < 3; c += 1) out[i + c] = (data[i + c] * alpha) / 255;
    out[i + 3] = alpha;
  }
  return out;
}

/** Light as the eye sees it, from 0 to 1. */
const light = (value: number) => (value / 255) ** 2.2;

/**
 * Most drawings are made for light pages, so one that is dark in large parts is better off on the light board. A light
 * one often stands on a coloured ground of its own, and only needs the dark board when there is nothing but light.
 */
function inkOf(data: Uint8ClampedArray): Pixels["ink"] {
  let [all, dark, bright] = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha <= AREA) continue;
    const seen = 0.2126 * light(data[i]) + 0.7152 * light(data[i + 1]) + 0.0722 * light(data[i + 2]);
    all += alpha;
    if (seen < 0.08) dark += alpha;
    if (seen > 0.55) bright += alpha;
  }
  return !all ? null : dark > all * 0.4 && bright < dark / 2 ? "dark" : bright > all * 0.9 ? "light" : null;
}

/** Both pictures as RGBA, each `width` by `height`. */
export function comparePixels(before: Uint8ClampedArray, after: Uint8ClampedArray, width: number, height: number): Pixels {
  const [a, b] = [solid(before), solid(after)];
  const moved = new Uint8Array(width * height);
  let blank = true;
  for (let at = 0, i = 0; at < moved.length; at += 1, i += 4) {
    let most = 0;
    for (let c = 0; c < 4; c += 1) most = Math.max(most, Math.abs(a[i + c] - b[i + c]));
    moved[at] = most;
    if (a[i + 3] > AREA || b[i + 3] > AREA) blank = false;
  }

  const marks = new Uint8ClampedArray(width * height * 4);
  const lost = new Uint8Array(width * height);
  const around = (at: number, visit: (index: number) => void) => {
    const column = at % width;
    const row = (at - column) / width;
    for (let y = Math.max(0, row - 1); y <= Math.min(height - 1, row + 1); y += 1) {
      for (let x = Math.max(0, column - 1); x <= Math.min(width - 1, column + 1); x += 1) visit(y * width + x);
    }
  };
  /** The darkest and the brightest value around a pixel in each of the two pictures. */
  const [low, high] = [new Uint8Array(8), new Uint8Array(8)];
  const [changedAt, lostAt]: number[][] = [[], []];
  let whole = 0;
  for (let at = 0; at < moved.length; at += 1) {
    if (moved[at] <= AREA) continue;
    let least = 255;
    low.fill(255);
    high.fill(0);
    around(at, (index) => {
      least = Math.min(least, moved[index]);
      for (let c = 0; c < 4; c += 1) {
        const [one, two] = [a[index * 4 + c], b[index * 4 + c]];
        if (one < low[c]) low[c] = one;
        if (one > high[c]) high[c] = one;
        if (two < low[c + 4]) low[c + 4] = two;
        if (two > high[c + 4]) high[c + 4] = two;
      }
    });
    if (least > AREA) whole += 1;
    // At the rim of the picture half of the neighbours are missing, so nothing can be said about them.
    const column = at % width;
    const inner = column > 0 && column < width - 1 && at >= width && at < moved.length - width;
    const even = (from: number) => [0, 1, 2, 3].every((c) => high[from + c] - low[from + c] <= AREA);
    if (moved[at] > EDGE || least > AREA || (inner && moved[at] > LINE && (even(0) || even(4)))) changedAt.push(at);
    if (inner && moved[at] > LOST) {
      const odd = [0, 1, 2, 3].some((c) => {
        const [one, two] = [a[at * 4 + c], b[at * 4 + c]];
        return one < low[c + 4] - LOST || one > high[c + 4] + LOST || two < low[c] - LOST || two > high[c] + LOST;
      });
      if (odd) {
        lost[at] = 1;
        lostAt.push(at);
      }
    }
  }
  const together = lostAt.filter((at) => {
    let near = 0;
    around(at, (index) => {
      near += lost[index];
    });
    return near >= 3;
  });
  for (const at of changedAt) around(at, (index) => marks.set(MARK, index * 4));
  return { changed: changedAt.length, patch: whole >= PATCH || together.length >= SMALL, blank, ink: inkOf(before), marks };
}
