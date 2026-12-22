const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * The markup as HTML in which the last digit of every coordinate that has all `decimals` stands in <i>: those
 * are the digits one decimal less would take away. The text itself is escaped, so it stays text.
 */
export function hotDigits(text: string, decimals: number): string {
  if (decimals < 1) return escape(text);
  const last = new RegExp(decimals === 1 ? "()(\\.\\d)(?!\\d)" : `(\\.\\d{${decimals - 1}})(\\d)(?!\\d)`, "g");
  let html = "";
  let done = 0;
  for (const match of text.matchAll(/\s(?:d|points|transform)="([^"]*)"/g)) {
    const from = match.index + match[0].length - 1 - match[1].length;
    html += escape(text.slice(done, from)) + escape(match[1]).replace(last, "$1<i>$2</i>");
    done = from + match[1].length;
  }
  return html + escape(text.slice(done));
}

/** The same with one part of the text set off. */
export function hotDigitsAround(text: string, decimals: number, part: { from: number; to: number } | null): string {
  if (!part) return hotDigits(text, decimals);
  return `${hotDigits(text.slice(0, part.from), decimals)}<mark>${hotDigits(text.slice(part.from, part.to), decimals)}</mark>${hotDigits(text.slice(part.to), decimals)}`;
}
