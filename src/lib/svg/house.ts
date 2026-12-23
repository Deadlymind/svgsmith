/** Several files on one page: their ids, their class names and the rules in their style sheets must never meet. */
import { mapSelectors, plainCss, splitList } from "./css";
import { applyChanges, attribute, type Change, changeAttribute, closing, decodeEntities, inside, localName, type Markup, readMarkup } from "./markup";
import { SVG_NS } from "./parse";

export type House = {
  /** Put in front of every name. */
  prefix: string;
  /** The element that takes the place of the <svg>, and a selector that finds this one only. */
  root: string;
  finds: string;
  /** The id of that element, when it gets a new one. */
  id?: string;
  /** Also rename ids that nothing in the file refers to. */
  all: boolean;
};

const NAME = String.raw`(?:[\w-]|[^\x00-\x7f]|\\[\da-f]{1,6}\s?|\\[^\da-f])+`;
const PIECES = new RegExp(String.raw`"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\[[^\]]*\]|([.#])(${NAME})`, "gi");
const LINK = /url\(\s*(["']?)\s*#((?:\\[\s\S]|[^"')\\])+?)\s*\1\s*\)/gi;
/** A name as the attribute writes it. */
const plain = (name: string) => name.replace(/\\(?:([\da-f]{1,6})\s?|([\s\S]))/gi, (_, hex?: string, char?: string) => (hex ? String.fromCodePoint(Number.parseInt(hex, 16) || 0xfffd) : (char as string)));
/** And as a selector writes it. */
export const inSelector = (name: string) => name.replace(/[^\w\u0080-\uffff-]/g, "\\$&");
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const unquoted = (text: string) => text.trim().replace(/^(["'])([\s\S]*)\1$/, "$2");

const isAnimation = (name: string) => /^(?:animate|set)$/.test(name);

/** Gives everything in the file that has a name a home of its own. `finds` is needed once a rule asks for more than names. */
export function moveIn(markup: Markup, { prefix, root, finds, id: rootId, all }: House): { changes: Change[]; found: boolean } {
  const { source, tags } = markup;
  const styles = tags.filter((tag) => localName(tag) === "style");
  const sheets = styles.map((tag) => plainCss(inside(source, tag), decodeEntities));
  const css = sheets.join("\n").replace(/\/\*[\s\S]*?\*\//g, " ");

  const known = new Set(tags.flatMap((tag) => attribute(tag, "id") ?? []));
  const own = attribute(markup.root, "id");
  const asked = new Set<string>();
  const classes = new Set<string>();
  mapSelectors(css, (selector) => selector.replace(PIECES, (whole, sign?: string, name = "") => ((sign === "." ? classes : sign ? asked : new Set()).add(plain(name)), whole)));
  const moves = new Set([...css.matchAll(new RegExp(`@(?:-\\w+-)?keyframes\\s+["']?(${NAME})`, "gi"))].map(([, name]) => name.trim()));
  const fonts = new Set([...css.matchAll(/@font-face\s*\{([^}]*)\}/gi)].flatMap(([, body]) => /font-family\s*:\s*([^;]+)/i.exec(body)?.slice(1).map(unquoted) ?? []));

  const id = (name: string): string => {
    const real = known.has(name) ? name : (() => { try { return decodeURIComponent(name); } catch { return name; } })();
    if (!known.has(real)) return name;
    asked.add(real);
    return rootId && real === own ? rootId : prefix + real;
  };
  const link = (text: string) => text.replace(LINK, (_, quote: string, name: string) => `url(${quote}#${id(known.has(name) ? name : plain(name))}${quote})`);
  const family = (list: string) => splitList(list).map((one) => (fonts.has(unquoted(one)) ? one.replace(unquoted(one), prefix + unquoted(one)) : one)).join(",");
  /** Names that stand in values: of motions and of fonts. */
  const values = (text: string) => {
    let out = link(text);
    if (moves.size) out = out.replace(/(animation(?:-name)?\s*:)([^;}]+)/gi, (_, before: string, value: string) => before + value.replace(new RegExp(`(?<![\\w-])(?:${[...moves].map(escaped).join("|")})(?![\\w-])`, "g"), (name) => prefix + name));
    if (fonts.size) out = out.replace(/(font-family\s*:)([^;}!]+)/gi, (_, before: string, value: string) => before + family(value)).replace(/((?:^|[;{\s])font\s*:[^;}]*?\d(?:[a-z]{2,4}|%)(?:\s*\/\s*[\w.%]+)?\s+)([^;}!]+)/gi, (_, before: string, value: string) => before + family(value));
    return out;
  };

  let found = false;
  const nested = tags.some((tag) => tag.parent && localName(tag) === "svg");
  const at = `:where(${finds})`;
  /** One selector of a list. Whatever names a class or an id of this file finds only its own; every other one is told where to look. */
  const housed = (selector: string, inRule: boolean): string => {
    const name = selector.trim();
    const renamed = name.replace(PIECES, (whole, sign?: string, one = "") => (!sign ? whole : sign === "#" && rootId && plain(one) === own ? `#${inSelector(rootId)}` : `${sign}${inSelector(prefix)}${one}`));
    if (inRule || !name) return renamed;
    const outermost = /^(?:svg(?![\w-])|:root(?![\w-]))/i.exec(renamed)?.[0];
    if (outermost) {
      found = true;
      // The file is no page of its own any more, so ":root" would be the page. ":not(._)" counts as much as it did.
      const rest = renamed.slice(outermost.length).replace(/^:root(?![\w-])/i, ":not(._)");
      if (outermost[0] === ":") return `${at}:not(._)${rest}`;
      return `${root}${at}${rest}${nested ? `,${at} ${renamed}` : ""}`;
    }
    const alone = name.replace(/:(?:not|is|where|has)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|\[[^\]]*\]/gi, "");
    if (new RegExp(`[.#]${NAME}`, "i").test(alone)) return renamed;
    found = true;
    // These could mean the outermost element as well.
    const itself = renamed[0] === "*" ? at + renamed.slice(1) : renamed.replace(/^(?:\[[^\]]*\]|:[\w-]+(?:\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))?)+/, (first) => first + at);
    return itself === renamed ? `${at} ${renamed}` : `${itself},${at} ${renamed}`;
  };
  const written = sheets.map((sheet) => {
    const named = mapSelectors(sheet, (list, inRule) => splitList(list).map((one) => housed(one, inRule)).join(","));
    return values(moves.size ? named.replace(new RegExp(`(@(?:-\\w+-)?keyframes\\s+["']?)(${NAME})`, "gi"), (_, before: string, name: string) => before + prefix + name) : named);
  });

  // First everything that refers to an id, so that it is known which of them are needed.
  const changes: Change[] = [];
  for (const tag of tags) {
    const name = localName(tag);
    for (const one of tag.attributes) {
      const { value } = one;
      let next = value;
      if (one.name === "id") continue;
      if (/^(?:xlink:)?href$/.test(one.name)) next = value.trim().startsWith("#") ? `#${id(value.trim().slice(1))}` : value;
      else if (one.name === "class") next = value.split(/\s+/).map((word) => (classes.has(word) ? prefix + word : word)).join(" ");
      else if (/^(?:begin|end)$/.test(one.name)) next = value.replace(/(^|;)(\s*)((?:\\[\s\S]|[^\s.;+\\])+)(?=\.[a-z])/gi, (_, before: string, blank: string, word: string) => before + blank + id(plain(word)));
      else if (/^aria-(?:labelledby|describedby|controls|owns|details)$/.test(one.name)) next = value.split(/\s+/).map(id).join(" ");
      else if (/^(?:from|to|by|values)$/.test(one.name) && isAnimation(name) && /href$/.test(attribute(tag, "attributeName") ?? "")) next = value.replace(/#([^;]+)/g, (_, word: string) => `#${id(word.trim())}`);
      else if (one.name === "font-family") next = fonts.size ? family(value) : value;
      else next = values(value);
      if (next !== value) changes.push(...changeAttribute(tag, one.name, next));
    }
  }
  for (const tag of tags) {
    const name = attribute(tag, "id");
    if (name !== null && (all || asked.has(name))) changes.push(...changeAttribute(tag, "id", id(name)));
  }
  styles.forEach((tag, index) => {
    const text = inside(source, tag);
    if (written[index] !== sheets[index]) changes.push({ from: tag.open, to: tag.open + text.length, text: written[index].replace(/&/g, "&amp;").replace(/</g, "&lt;") });
  });
  return { changes, found };
}

/** Older programs write "svg:path". On a page nobody knows what that is. */
export function plainNames(source: string): string {
  const markup = source.includes(SVG_NS) ? readMarkup(source) : null;
  const prefix = markup?.root.attributes.find((one) => one.name.startsWith("xmlns:") && one.value === SVG_NS)?.name.slice(6);
  if (!markup || !prefix || !markup.root.name.startsWith(`${prefix}:`)) return source;
  const long = prefix.length + 1;
  return applyChanges(
    source,
    markup.tags.flatMap((tag): Change[] => {
      if (!tag.name.startsWith(`${prefix}:`)) return [];
      const end = closing(source, tag);
      const names = [{ from: tag.start + 1, to: tag.start + 1 + long, text: "" }, ...(tag.empty ? [] : [{ from: end + 2, to: end + 2 + long, text: "" }])];
      return tag.parent || attribute(tag, "xmlns") ? names : [...names, ...changeAttribute(tag, "xmlns", SVG_NS)];
    }),
  );
}
