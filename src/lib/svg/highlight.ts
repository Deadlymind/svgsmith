/** Above this length the code view shows plain text, which keeps typing responsive. */
export const HIGHLIGHT_LIMIT = 300_000;

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function span(kind: string, text: string): string {
  return text === "" ? "" : `<span class="tok-${kind}">${escapeHtml(text)}</span>`;
}

/**
 * Colours XML markup. Returns HTML made only of <span class="tok-…"> wrappers around escaped
 * text, so it can be put in the page with innerHTML: whatever the SVG contains, it stays text.
 */
export function highlightXml(source: string): string {
  let html = "";
  let i = 0;
  const n = source.length;
  const until = (end: string, from: number) => {
    const at = source.indexOf(end, from);
    return at < 0 ? n : at + end.length;
  };
  while (i < n) {
    if (source[i] !== "<") {
      let next = source.indexOf("<", i);
      if (next < 0) next = n;
      html += span("text", source.slice(i, next));
      i = next;
      continue;
    }
    if (source.startsWith("<!--", i)) {
      const end = until("-->", i + 4);
      html += span("comment", source.slice(i, end));
      i = end;
      continue;
    }
    if (source.startsWith("<![CDATA[", i)) {
      const end = until("]]>", i + 9);
      html += span("cdata", source.slice(i, end));
      i = end;
      continue;
    }
    if (source.startsWith("<?", i) || source.startsWith("<!", i)) {
      const end = until(source[i + 1] === "?" ? "?>" : ">", i + 2);
      html += span("meta", source.slice(i, end));
      i = end;
      continue;
    }
    // An element tag: punctuation, name, then attributes up to the closing bracket.
    const openLength = source[i + 1] === "/" ? 2 : 1;
    html += span("punct", source.slice(i, i + openLength));
    i += openLength;
    let start = i;
    while (i < n && !/[\s/>]/.test(source[i])) i++;
    html += span("tag", source.slice(start, i));
    while (i < n && source[i] !== ">") {
      const char = source[i];
      if (/\s/.test(char)) {
        start = i;
        while (i < n && /\s/.test(source[i])) i++;
        html += escapeHtml(source.slice(start, i));
      } else if (char === "/" || char === "=") {
        html += span("punct", char);
        i++;
      } else if (char === '"' || char === "'") {
        let end = source.indexOf(char, i + 1);
        end = end < 0 ? n : end + 1;
        html += span("value", source.slice(i, end));
        i = end;
      } else if (char === "<") {
        break;
      } else {
        start = i;
        while (i < n && !/[\s=/>"'<]/.test(source[i])) i++;
        html += span("attr", source.slice(start, i));
      }
    }
    if (source[i] === ">") {
      html += span("punct", ">");
      i++;
    }
  }
  return html;
}

/** Plain JavaScript and CSS snippets get light colouring too: strings, comments and JSX tags. */
export function highlightCode(source: string): string {
  let html = "";
  const pattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|(<\/?)([A-Za-z][\w.]*)|\b(import|export|default|function|return|type|from|const)\b/g;
  let last = 0;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    html += escapeHtml(source.slice(last, match.index));
    if (match[1]) html += span("comment", match[1]);
    else if (match[2]) html += span("value", match[2]);
    else if (match[3]) html += span("punct", match[3]) + span("tag", match[4]);
    else html += span("keyword", match[5]);
    last = match.index + match[0].length;
  }
  return html + escapeHtml(source.slice(last));
}
