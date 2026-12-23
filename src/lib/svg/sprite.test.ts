import { describe, expect, it } from "vitest";
import { readNames, writeNames } from "./access";
import { readMarkup } from "./markup";
import { forPage, symbolId, symbolPicture, toSprite, usage } from "./sprite";

const options = { prefix: "", currentColor: false };
const icon = (body: string, root = 'viewBox="0 0 24 24"') => `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${body}</svg>`;

describe("toSprite", () => {
  it("makes one symbol of every file and keeps what its shapes inherit", () => {
    const { svg, symbols, skipped } = toSprite([{ name: "Arrow Left.min.svg", svg: icon('<path d="M1 1h2"/>', 'viewBox="0 0 24 24" width="48" fill="none" stroke="currentColor" stroke-width="2" data-x="1"') }, { name: "broken.svg", svg: "<svg" }, { name: "no-size.svg", svg: icon("", "") }], options);
    expect(svg).toBe('<svg xmlns="http://www.w3.org/2000/svg">\n<symbol id="arrow-left" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 1h2"/></symbol>\n</svg>\n');
    expect(symbols).toMatchObject([{ id: "arrow-left", name: "Arrow Left.min.svg", viewBox: "0 0 24 24", width: 48, height: 48 }]);
    expect(skipped).toEqual(["broken.svg", "no-size.svg"]);
  });

  it("never lets the ids and classes of two files meet", () => {
    const body = '<style>.a{fill:url(#g)}#g,.b:hover{color:red}</style><linearGradient id="g"/><path class="a other" fill="url(#g)" d="M1 1h2"/><use href="#g"/>';
    const { svg } = toSprite([{ name: "x.svg", svg: icon(body) }, { name: "x.svg", svg: icon(body) }], options);
    expect(svg).toContain('<symbol id="x" ');
    expect(svg).toContain('<symbol id="x-2" ');
    expect(svg).toContain('.x-2--a{fill:url(#x-2--g)}#x-2--g,.x-2--b:hover{color:red}');
    expect(svg).toContain('<path class="x--a other" fill="url(#x--g)" d="M1 1h2"/><use href="#x--g"/>');
    expect(new Set([...svg.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id)).size).toBe(4);
  });

  it("lets colours follow the text only when asked to", () => {
    const file = [{ name: "a.svg", svg: icon('<path fill="#f00" stroke="none" d="M1 1h2"/>') }];
    expect(toSprite(file, options).svg).toContain('fill="#f00"');
    expect(toSprite(file, { ...options, currentColor: true }).svg).toContain('fill="currentColor" stroke="none"');
    const styled = [{ name: "a.svg", svg: icon('<style>.a{fill:none;stroke:#f00!important}</style><path class="a" style="stop-color:#0f0;fill:#ff0000" d="M1 1h2"/><mask id="m"><path fill="#fff" d="M0 0h9"/></mask>') }];
    const { svg, colourful } = toSprite(styled, { ...options, currentColor: true });
    expect(svg).toContain(".a--a{fill:none;stroke:currentColor!important}");
    expect(svg).toContain('style="stop-color:#0f0;fill:currentColor"');
    expect(svg).toContain('<mask fill="#000" id="a--m"><path fill="#fff"');
    expect(colourful).toEqual([]);
  });

  it("keeps rules for the names of elements inside their own symbol", () => {
    const { svg } = toSprite([{ name: "x.svg", svg: icon('<style>path, g > circle{fill:red}svg{color:red}.b path{fill:blue}@media print{path{fill:none}}@keyframes k{from{r:1}50%{r:2}}</style><path d="M1 1h2"/>') }], options);
    // ":where" adds no weight. With "#x path" the rule would suddenly beat a class.
    expect(svg).toContain("<style>:where(#x) path,:where(#x) g > circle{fill:red}symbol:where(#x){color:red}.x--b path{fill:blue}@media print{:where(#x) path{fill:none}}@keyframes x--k{from{r:1}50%{r:2}}</style>");
  });

  it("makes an icon that says nothing about its colour follow the text, and leaves several colours alone", () => {
    const files = [
      { name: "plain.svg", svg: icon('<path d="M1 1h2v2z"/>') },
      { name: "flag.svg", svg: icon('<path fill="#f00" d="M1 1h2v2z"/><path d="M4 1h2v2z"/>') },
      { name: "glow.svg", svg: icon('<linearGradient id="g"/><path fill="url(#g)" d="M1 1h2v2z"/>') },
    ];
    const { symbols, colourful } = toSprite(files, { ...options, currentColor: true });
    expect(symbols.map(({ colour }) => colour)).toEqual(["#000000", "#000000", "#000000"]);
    expect(toSprite([{ name: "a.svg", svg: icon('<path fill="#0A0" d="M1 1h2v2z"/>') }], { ...options, currentColor: true }).symbols[0].colour).toBe("#00aa00");
    expect(symbols[0].markup).toBe('<symbol id="plain" viewBox="0 0 24 24" fill="currentColor"><path d="M1 1h2v2z"/></symbol>');
    expect(symbols[1].markup).toContain('<path fill="#f00" d="M1 1h2v2z"/><path d="M4 1h2v2z"/>');
    expect(colourful).toEqual(["flag.svg", "glow.svg"]);
  });

  it("keeps what a page does with the <svg> itself", () => {
    const [{ markup }] = toSprite([{ name: "a.svg", svg: icon('<path d="M1 1h2"/>', 'viewBox="0 0 24 24" width="48" height="48" transform="rotate(90)" style="width:3em;background:#ff0000;opacity:.5" shape-rendering="crispEdges" id="Layer_1" version="1.1"') }], options).symbols;
    // About the middle: (12, 0) at the top comes to lie at (24, 12) on the right.
    expect(markup).toBe('<symbol id="a" viewBox="0 0 24 24" style="background:#ff0000;opacity:.5" shape-rendering="crispEdges"><rect x="0" y="0" width="24" height="24" fill="#ff0000" stroke="none"/><g transform="matrix(0 1 -1 0 24 0)"><path d="M1 1h2"/></g></symbol>');
  });

  it("lets rules that count find the same shapes in every browser", () => {
    // Chrome does not copy a <style> into a <use>, others do. Without the <desc> the second path would be the first or the second.
    const [{ markup }] = toSprite([{ name: "a.svg", svg: icon("<style>path:nth-child(2){fill:red}</style><path d='M1 1h2'/>") }], options).symbols;
    expect(markup).toBe("<style>:where(#a) path:nth-child(2){fill:red}</style><symbol id=\"a\" viewBox=\"0 0 24 24\"><desc/><path d='M1 1h2'/></symbol>");
  });

  it("never gives a name inside a symbol that of another symbol", () => {
    const { svg } = toSprite([{ name: "a.svg", svg: icon('<path id="b" d="M1 1h2"/>') }, { name: "a-b.svg", svg: icon('<path d="M1 1h2"/>') }], options);
    expect([...svg.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id)).toEqual(["a", "a--b", "a-b"]);
  });

  it("draws every symbol through the <use> it tells people to write", () => {
    const sprite = toSprite([{ name: "a.svg", svg: icon('<path xlink:href="#a" d="M1 1h2"/>', 'xmlns:xlink="http://www.w3.org/1999/xlink" width="20" height="10"') }], { ...options, prefix: "tool-" });
    const picture = symbolPicture(sprite, sprite.symbols[0], { color: "#123456" });
    expect(readMarkup(picture)?.root.children.map((tag) => tag.name)).toEqual(["symbol", "use"]);
    expect(picture).toContain('viewBox="0 0 20 10" width="20" height="10" color="#123456"');
    expect(symbolPicture(sprite, sprite.symbols[0])).toContain('color="#000000"');
    expect(usage(sprite.symbols[0], "file", "sprite.svg")).toContain('<use href="sprite.svg#tool-a" />');
    expect(usage(sprite.symbols[0], "page", "sprite.svg")).toContain('<use href="#tool-a" />');
    expect(readMarkup(forPage(sprite))?.root.attributes.map((one) => one.name)).toContain("aria-hidden");
  });

  it.each([["24 Hours.svg", "", "icon-24-hours"], ["Übergröße.svg", "", "übergröße"], ["#.svg", "", "icon"], ["a.svg", "i-", "i-a"]])("names a symbol after its file: %s", (file, prefix, id) => {
    expect(symbolId(file, prefix)).toBe(id);
  });
});

describe("title and description", () => {
  it("are written first in the file and read again", () => {
    const names = { title: 'Anvil & "hammer"', description: "Two <tools>", decorative: false };
    const next = writeNames(icon('<g><title>Not this one</title></g><path d="M1 1h2"/>'), names);
    expect(next).toContain('<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>Anvil &amp; "hammer"</title><desc>Two &lt;tools&gt;</desc><g>');
    expect(readNames(next)).toEqual(names);
    expect(writeNames(next, { title: "", description: "", decorative: false })).toBe(icon('<g><title>Not this one</title></g><path d="M1 1h2"/>'));
  });

  it("replace what was there and can hide a decoration", () => {
    const old = icon("<title>Old\n name</title><desc>x</desc>", 'aria-label="Older"');
    expect(readNames(old).title).toBe("Old name");
    const next = writeNames(old, { title: "New", description: "", decorative: true });
    expect(next).toContain("><title>New</title></svg>");
    expect(next).toContain('aria-hidden="true"');
    expect(next).not.toMatch(/role=|aria-label|<desc>/);
    expect(writeNames('<svg xmlns="http://www.w3.org/2000/svg"/>', { title: "A", description: "", decorative: false })).toBe('<svg role="img" xmlns="http://www.w3.org/2000/svg"><title>A</title></svg>');
  });

  it("keeps the numbers of a tiny icon", () => {
    const tiny = toSprite([{ name: "tiny.svg", svg: icon('<path d="M.0041 .0042h.01"/>', 'viewBox="0 0 .02437 .02437" style="background:#ff0000"') }], options);
    expect(tiny.symbols[0].viewBox).toBe("0 0 0.02437 0.02437");
    expect(tiny.symbols[0].markup).toContain('width="0.02437" height="0.02437"');
    expect(symbolPicture(tiny, tiny.symbols[0])).toContain('viewBox="0 0 0.02437 0.02437" width="0.02437" height="0.02437"');
  });
});
