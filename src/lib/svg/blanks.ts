/**
 * Blanks in the HTML of a <foreignObject>. SVGO cuts them off at both ends of every text there, so that "a <b>b</b> c"
 * becomes "abc", and its readable output puts line breaks between words that belong together. For the time of a run
 * every such text gets two guards that SVGO takes for letters.
 */
import { applyChanges, attribute, type Change, closing, localName, type Markup, type Tag } from "./markup";

const [OPEN, CLOSE] = ["\u{10fffc}", "\u{10fffd}"];
/** Bytes that both together take in a file. */
const WEIGHT = 8;
/** SVGO leaves the text in these alone. */
const OWN = new Set(["style", "script", "text", "tspan", "textPath", "title", "desc", "a"]);
const ASIDE = /(<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>)/;

export function guardBlanks({ source, tags }: Markup, pretty: boolean): string {
  const changes: Change[] = [];
  const exact = /white-space/i.test(source);
  const visit = (tag: Tag, keeps: boolean) => {
    const name = localName(tag);
    const all = keeps || exact || name === "pre" || name === "textarea" || attribute(tag, "xml:space") === "preserve";
    let at = tag.open;
    const text = (from: number, to: number) => {
      let start = from;
      for (const piece of source.slice(from, to).split(ASIDE)) {
        const end = start + piece.length;
        // Between two elements without a blank there is something to guard only when line breaks will be added.
        if (!piece.startsWith("<") && (piece || pretty)) changes.push({ from: start, to: end, text: OPEN + (all ? piece : piece.replace(/\s+/g, " ")) + CLOSE });
        start = end;
      }
    };
    for (const child of tag.children) {
      if (!OWN.has(name)) text(at, child.start);
      visit(child, all);
      at = child.end;
    }
    if (!OWN.has(name) && !tag.empty) text(at, closing(source, tag));
  };
  const outermost = (tag: Tag): boolean => localName(tag) === "foreignObject" && !within(tag.parent);
  const within = (tag: Tag | null): boolean => tag !== null && (localName(tag) === "foreignObject" || within(tag.parent));
  for (const tag of tags) if (outermost(tag)) visit(tag, false);
  return applyChanges(source, changes);
}

const GUARDED = new RegExp(`\\s*${OPEN}([^${CLOSE}]*)${CLOSE}\\s*`, "gu");
export const freeBlanks = (output: string): string => (output.includes(OPEN) ? output.replace(GUARDED, "$1") : output);
/** What the guards weigh in a text. */
export const guardsIn = (text: string): number => (text.startsWith(OPEN) ? WEIGHT : 0);
