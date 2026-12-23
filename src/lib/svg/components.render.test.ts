// The other way round: the component is compiled and drawn by React itself, and has to give back the file it was made of.
import { readFileSync } from "node:fs";
import { createElement, type FunctionComponent } from "react";
import * as runtime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { toComponent } from "./components";
import { readTree, type XmlNode } from "./tree";

function draw(code: string, props: Record<string, unknown>): string {
  const { outputText } = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } });
  const made = { exports: {} as { default?: FunctionComponent } };
  new Function("module", "exports", "require", outputText)(made, made.exports, (name: string) => (name === "react/jsx-runtime" ? runtime : {}));
  if (!made.exports.default) throw new Error("The component is not exported.");
  return renderToStaticMarkup(createElement(made.exports.default, props));
}

/** Without what may differ: the order of attributes and of a style, and the blanks in it. */
function plain(node: XmlNode | null): unknown {
  if (node === null || typeof node === "string") return node?.replace(/\s+/g, " ").trim();
  const attributes = node.attributes.map(([name, value]) => [name, name === "style" ? value.split(";").flatMap((one) => one.replace(/\s+/g, "") || []).sort().join(";") : value]);
  return [node.name, Object.fromEntries(attributes.sort(([a], [b]) => a.localeCompare(b))), ...node.children.map(plain).filter(Boolean)];
}

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24">${body}</svg>`;
const files: [name: string, source: string][] = [
  ["the rhinoceros", readFileSync("public/samples/rhinoceros.svg", "utf8")],
  ["the pen with its style sheet", readFileSync("public/samples/pen-tool-icon.svg", "utf8")],
  ["the hammer with its animations", readFileSync("public/samples/hammer-at-work.svg", "utf8")],
  ["links, masks and texts", svg('<defs><linearGradient id="a" x1="0"><stop offset="0" stop-color="red"/></linearGradient><path id="b" d="M0 0h4"/></defs><use xlink:href="#b" fill="url(#a)"/><text x="1" y="2" xml:space="preserve" font-size="3">Two <tspan font-weight="700">bold</tspan> words &amp; {braces} "quoted" \\ `ticks`</text>')],
  ["styles of every kind", svg('<path style="fill:#f00;stroke-width:2px;-webkit-mask-image:none;--own-value:3;opacity:.4" d="M0 0h1" data-part="x" aria-hidden="true" tabindex="0" class="a b"/>')],
];

/** Two components on one page must not take each other's gradients and rules: what a file refers to gets the name of the component in front. */
function renamed(source: string): string {
  const all = (pattern: RegExp) => new Set([...source.matchAll(pattern)].map(([, name]) => name));
  const [ids, classes, motions] = [all(/(?:href="|url\()#([\w-]+)/g), all(/\.([a-z][\w-]*)(?=\s*\{)/g), all(/@keyframes ([\w-]+)/g)];
  const own = (names: Set<string>, name: string) => (names.has(name) ? `Drawing-${name}` : name);
  return source
    .replace(/(\sid="|href="#|url\(#)([\w-]+)/g, (_, before: string, id: string) => before + own(ids, id))
    .replace(/(\sclass=")([^"]*)/g, (_, before: string, names: string) => before + names.split(" ").map((name) => own(classes, name)).join(" "))
    .replace(/<style[\s\S]*?<\/style>/g, (sheet) => sheet.replace(/\.([a-z][\w-]*)(?=\s*\{)/g, (_, name: string) => `.${own(classes, name)}`).replace(/(@keyframes |animation: )([\w-]+)/g, (_, before: string, name: string) => before + own(motions, name)));
}

describe("a React component, drawn by React", () => {
  it.each(files)("gives back %s", (_, source) => {
    const code = toComponent(source, "react", { name: "Drawing", typescript: true, spreadProps: true, currentColor: false, emSize: false });
    // What only a drawing program understands is left out on purpose.
    const wanted = renamed(source).replace(/<metadata[\s\S]*?<\/metadata>|<hw:[^>]*\/>/g, "").replace(/\s(?!xlink:|xml:|xmlns:xlink)[\w-]+:[\w-]+="[^"]*"/g, "");
    expect(plain(readTree(draw(code, {})))).toEqual(plain(readTree(wanted)));
  });

  it("hands on what the page gives it", () => {
    const code = toComponent(svg('<path d="M0 0h1"/>'), "react", { name: "Drawing", typescript: false, spreadProps: true, currentColor: true, emSize: true });
    const drawn = draw(code, { className: "big", "aria-label": "Anvil", width: 48 });
    expect(drawn).toContain('class="big"');
    expect(drawn).toContain('aria-label="Anvil"');
    expect(drawn).toContain('width="48"');
    expect(drawn).toContain('height="1em"');
    expect(drawn).toContain('fill="currentColor"');
  });
});
