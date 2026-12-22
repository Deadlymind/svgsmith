/** Where two versions of a text differ: the part between what they share at both ends. */
export function changedPart(before: string, after: string): { from: number; to: number } {
  const most = Math.min(before.length, after.length);
  let from = 0;
  while (from < most && before.charCodeAt(from) === after.charCodeAt(from)) from += 1;
  let tail = 0;
  while (tail < most - from && before.charCodeAt(before.length - 1 - tail) === after.charCodeAt(after.length - 1 - tail)) tail += 1;
  return { from, to: after.length - tail };
}

/** Line and column of a place in a text, both counted from 0. */
export function lineOf(text: string, index: number): { line: number; column: number } {
  let line = 0;
  let start = 0;
  for (let next = text.indexOf("\n"); next >= 0 && next < index; next = text.indexOf("\n", next + 1)) {
    line += 1;
    start = next + 1;
  }
  return { line, column: index - start };
}

/** Where a line begins, counted from 1 as parsers do. */
export function startOfLine(text: string, line: number): number {
  let at = 0;
  for (let count = 1; count < line; count += 1) {
    const next = text.indexOf("\n", at);
    if (next < 0) return at;
    at = next + 1;
  }
  return at;
}
