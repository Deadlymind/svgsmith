import { optimize } from "svgo";
import { describe, expect, it } from "vitest";
import { run, type Taken } from "./optimize";
import { PRESETS, type PresetId, type Settings } from "./plugins";

const X = 'xmlns="http://www.w3.org/2000/svg"';
const preset = (id: PresetId, change: Partial<Settings> = {}): Settings => ({ ...(PRESETS.find((one) => one.id === id)?.settings as Settings), ...change });
const svg = (body: string, more = 'viewBox="0 0 40 20"') => `<svg ${X} ${more}>${body}</svg>`;
const make = (source: string, id: PresetId = "default", change: Partial<Settings> = {}) => run(optimize, source, preset(id, change));
const body = (source: string, id: PresetId = "default", change: Partial<Settings> = {}) => make(source, id, change).output;
const shape = (more = "", x = 2) => `<path ${more} d="M${x} 2h8v8h-8z"/>`;

describe("what the result must not lose", () => {
  it("keeps a sheet of symbols that shows nothing by itself", () => {
    const symbol = `<symbol id="anvil" viewBox="0 0 9 9"><path id="top" d="M1 1h7v7z"/></symbol>`;
    for (const sheet of [svg(symbol), svg(`<defs>${symbol}</defs>`, 'width="0" height="0"'), svg(symbol, 'style="display:none"')]) {
      for (const id of ["safe", "default", "aggressive"] as const) expect(body(sheet, id)).toMatch(/<symbol id="anvil" viewBox="0 0 9 9"><path id="top"/);
    }
    expect(make(svg(symbol)).left.map(([, why]) => why)).toContain("library");
    // In a drawing nothing shows the symbol. It goes, and that is said.
    const drawing = make(svg(`${symbol}${shape()}`));
    expect(drawing.output).not.toContain("symbol");
    expect(drawing.taken).toEqual<Taken>({ symbol: 1, shape: 1 });
  });

  it("tells about hidden layers and unused pictures", () => {
    const { taken, output } = make(svg(`<g style="display:none">${shape()}${shape("", 9)}<text x="3" y="3">old</text></g>${shape("", 20)}`));
    expect(output).not.toContain("old");
    expect(taken).toEqual<Taken>({ shape: 2, text: 1 });
    expect(make(svg(shape())).taken).toEqual({});
  });

  it("tells a shape that rounding made disappear from one that was hidden", () => {
    const drawing = svg(`${shape()}<path fill="#00f" d="M30.1 4.1l.2.1-.1.2z"/><circle cx="9" cy="9" r="0"/>`);
    const { taken, takers } = make(drawing, "default", { precision: 0 });
    expect(taken).toEqual<Taken>({ shape: 1, speck: 1 });
    expect(takers).toEqual(["removeHiddenElems"]);
    expect(make(drawing).taken).toEqual<Taken>({ shape: 1 });
  });

  it("keeps the blanks between words in the HTML of a foreignObject, also when the code is laid out", () => {
    const html = '<div xmlns="http://www.w3.org/1999/xhtml"><p>Hello <b>big</b> <i>wide</i> world, un<b>believ</b>able</p>\n  <pre>  a\n b </pre></div>';
    const source = svg(`<foreignObject width="40" height="20">${html}</foreignObject>`);
    for (const id of ["safe", "default", "aggressive"] as const) {
      for (const pretty of [false, true]) {
        const output = body(source, id, { pretty });
        expect(output).toContain("<p>Hello <b>big</b> <i>wide</i> world, un<b>believ</b>able</p> <pre>  a\n b </pre>");
        expect(output).not.toMatch(/[\u{10fffc}\u{10fffd}]/u);
      }
    }
  });

  it("keeps attributes that browsers read and SVGO does not know", () => {
    const output = body(svg('<a href="https://a.example/" rel="nofollow" download="x"><circle cx="9" cy="9" r="5" pathLength="100" fill="none" stroke="red" stroke-dasharray="25"/></a><g transform-origin="9 9" transform="rotate(45)"><path d="M1 1h7"/><path d="M1 1v7"/></g>'));
    for (const one of ['rel="nofollow"', 'download="x"', 'pathLength="100"', 'transform-origin="9 9"', 'transform="rotate(45)"']) expect(output).toContain(one);
    expect(body(svg('<path id="p" d="M1 1h7"/><animate href="#p" attributeName="opacity" values="0;1" dur="1s"/>'))).toMatch(/<path id="(\w+)".*<animate[^>]*href="#\1"/);
  });

  it("keeps ids that only the clock of an animation or a screen reader asks for", () => {
    const source = svg(`<rect id="the-button" width="9" height="9" aria-controls="panel"/><circle id="panel" r="3"><set id="first" attributeName="r" to="5" begin="the-button.click" dur="1s"/><set attributeName="r" to="4" begin="0s; the-button.click+1s; first.end"/></circle>`);
    const output = body(source);
    for (const id of ["the-button", "panel", "first"]) expect(output).toContain(`id="${id}"`);
  });

  it("keeps the real size of a drawing in millimetres, and the size of a drawing within", () => {
    const inner = `<svg x="2" y="2" width="10" height="10" viewBox="0 0 100 100"><path d="M0 0h100v100z"/></svg>`;
    const output = body(svg(inner, 'width="13mm" height="1in" viewBox="0 0 40 20"'));
    expect(output).toContain('width="13mm" height="1in"');
    // The switch is about the picture as a whole.
    expect(body(svg(inner, 'width="40" height="20" viewBox="0 0 40 20"'), "aggressive")).toMatch(/^<svg xmlns="[^"]*" viewBox="0 0 40 20"><svg width="10" height="10"/);
    // 100 by 40 with a square viewBox: 30 empty units on both sides.
    expect(body(svg(shape(), 'width="100" height="40" viewBox="0 0 40 40"'), "aggressive")).toContain('viewBox="-30 0 100 40"');
  });

  it("does not delete what is drawn again elsewhere or shown again inside", () => {
    expect(body(svg(`<g opacity="0">${shape('id="a"')}</g><use href="#a" x="9"/>`))).toMatch(/<path id="(\w+)".*<use[^>]*href="#\1"/);
    expect(body(svg(`<g visibility="hidden"><path d="M1 1h7"/><g visibility="visible">${shape()}</g></g>`))).toContain('visibility="visible"');
  });

  it("does not take a slanted line or the inside of a symbol for something beside the picture", () => {
    expect(body(svg('<line x1="2" y1="18" x2="38" y2="2" stroke="red"/>'), "aggressive")).toContain('stroke="red"');
    const outside = '<path d="M90 90h8v8z"/>';
    expect(body(svg(`<symbol id="s" viewBox="0 0 100 100">${outside}</symbol><use href="#s"/>${shape()}`), "aggressive")).toMatch(/M90 90|m90 90/);
    const { output, taken } = make(svg(`${shape('fill="red"')}${outside}`), "aggressive");
    expect(output).not.toContain("90");
    expect(taken).toEqual<Taken>({ shape: 1 });
  });
});

describe("style sheets", () => {
  const css = (rules: string, drawing: string, more?: string) => svg(`<style>${rules}</style>${drawing}`, more);

  it("lets rules that count or name the elements find what they found before", () => {
    const counted = make(css("path:nth-child(3){fill:red}", `<g>${shape()}</g>${shape("", 20)}`));
    expect(counted.output).toMatch(/<\/style><g><path[^>]*><\/g><path/);
    expect(counted.left).toContainEqual(["collapseGroups", "rules"]);
    expect(body(css("g{fill:red}", `<g>${shape()}</g><g>${shape("", 20)}</g>`))).toContain("<g>");
    expect(body(css(".a path{fill:red}", `<g class="a">${shape()}</g><g class="a">${shape("", 20)}</g>`))).toContain('<g class="a">');
    expect(body(css('[fill="#ff0000"]{opacity:.5}', shape('fill="#ff0000"')), "safe")).toContain('fill="#ff0000"');
    // A bar that gets its round corners from the style sheet has to stay a bar.
    expect(body(css(".r{rx:3px}", '<rect class="r" width="9" height="9"/><rect class="r" x="20" width="9" height="9"/>'))).toMatch(/<rect.*<rect/);
    expect(body(svg('<ellipse cx="9" cy="9" rx="3" ry="3" style="rx:6px"/>'), "safe")).toContain("<ellipse");
  });

  it("keeps rules SVGO cannot read, and the order in which styles win", () => {
    const modern = "@media (width >= 600px){.a{fill:red}}.b{&:hover{fill:#00f}}";
    const written = modern.replace(/([{}])/g, " $1 ").replace("&", "&amp;");
    for (const id of ["safe", "default", "aggressive"] as const) expect(body(css(written, shape('class="a b"')), id).replace(/&gt;/g, ">").replace(/&amp;/g, "&")).toContain(modern);
    expect(body(css(".a\\:b{fill:red}", `${shape('class="a:b"')}${shape('class="a:b"', 20)}`))).toContain(".a\\:b{fill:red}");
    // LibreOffice wraps its style sheet like this.
    expect(body(svg(`<style>/* <![CDATA[ */ .t{fill:red} /* ]]> */</style>${shape('class="t"')}`), "safe")).toContain("<style>.t{fill:red}</style>");
    // The group's own style would beat the blue of the path.
    expect(body(svg(`<g style="fill:red">${shape('fill="#00f"')}</g>`))).not.toMatch(/<path[^>]*fill:red/);
    // Two shapes share the rule, one of them says it differently. As an attribute that would lose.
    expect(body(css(".a{fill:red}", `${shape('class="a"')}${shape('class="a" style="fill:#00f"', 20)}`), "aggressive")).toContain('style="fill:#00f"');
  });

  it("finds a reference that is written with blanks", () => {
    expect(body(svg(`<linearGradient id="glow"><stop stop-color="red"/><stop offset="1"/></linearGradient>${shape('fill="url( #glow )"')}`))).toMatch(/id="(\w)".*url\(#\1\)/);
  });
});

describe("what a <use> hands down", () => {
  const square = "M10 2h8v8h-8z";
  const used = (inside: string, use: string) => body(svg(`<defs><g id="g">${inside}</g></defs><use href="#g" ${use}/>`));

  it("does not reach a shape that says it is black, or as thin as usual", () => {
    // On their own both values could go, for black and 1 are what a browser takes anyway.
    expect(used(`<path fill="#000" d="${square}"/>${shape("", 20)}`, 'fill="red"').match(/<path fill="#000"/g)).toHaveLength(1);
    expect(used(`<path fill="none" stroke="red" stroke-width="1" d="M1 1h7"/><path fill="none" stroke="red" d="M1 9h7"/>`, 'stroke-width="5"').match(/stroke-width="1"/g)).toHaveLength(1);
    expect(body(svg(`<g fill="red"><g id="x"><path fill="red" d="${square}"/>${shape("", 20)}</g></g><use href="#x" y="9" fill="#00f"/>`))).toMatch(/<path fill="red"[^>]*><path (?!fill)/);
  });

  it("does not change when the colour of two shapes is alike", () => {
    // The shared red may not move up to the group: the copies are drawn outside of it.
    const output = body(svg(`<g><path id="a" fill="red" d="${square}"/><path id="b" fill="red" d="M20 2h8v8h-8z"/></g><use href="#a" y="9"/><use href="#b" y="9"/>`));
    expect(output.match(/<path[^>]*fill="red"/g)).toHaveLength(2);
  });

  it("gives an outline its last side, although the shape by itself has no line", () => {
    const output = used('<path d="M2 2L20 2L11 18Z"/>', 'fill="none" stroke="red" stroke-width="3"');
    expect(output).toMatch(/ d="[^"]*z"/i);
  });

  it("is not known in a library, where the page decides", () => {
    const sheet = '<symbol id="s" viewBox="0 0 24 24"><path fill="#000" d="M1 1h2v2H1z"/><path d="M12 2l10 6-10 6L2 8z"/></symbol>';
    expect(body(svg(sheet, 'width="0" height="0"'))).toMatch(/<path fill="#000"[^>]*><path (?!fill)/);
  });
});

describe("lines", () => {
  it("of two shapes stay two, where the second lies over the first", () => {
    const line = (x: number, more = "") => `<path fill="red" stroke="#000" stroke-width="6" ${more} d="M${x} 4h10v10h-10z"/>`;
    expect(body(svg(line(4) + line(15))).match(/<path/g)).toHaveLength(2);
    const thin = 'fill="none" stroke="#000" stroke-opacity=".5" stroke-width="6"';
    expect(body(svg(`<path ${thin} d="M4 4h10v10"/><path ${thin} d="M15 4h10v10"/>`)).match(/<path/g)).toHaveLength(2);
  });
});

describe("numbers", () => {
  it("keeps more digits where the drawing is tiny or enlarged later", () => {
    const tiny = make(svg('<path d="M.01234 .02345L.08765 .07654L.05432 .01111z"/>', 'viewBox="0 0 .1 .1"'));
    expect(tiny.finer).toBe(2);
    expect(tiny.output).toContain(".01234.02345");
    expect(make(svg('<g transform="scale(1000)" fill="none" stroke="red" stroke-width=".001"><circle cx=".012345" cy=".012345" r=".005"/></g>')).finer).toBe(3);
    expect(make(svg(shape(), 'viewBox="0 0 24 24"')).finer).toBe(0);
  });

  it("keeps small factors and angles", () => {
    expect(body(svg('<g transform="translate(1 2) scale(.00333333)"><path id="a" d="M0 0h3000v1500z"/><text>x</text></g>'))).toContain("scale(.00333333)");
    // The arc tangent of 0.2 is 11.3099 degrees.
    expect(body(svg('<circle cx="9" cy="5" r="4" transform="matrix(1 .2 0 1 0 0)"/>'))).toContain("skewY(11.31)");
  });

  it("does not join dashes that are measured along the whole path, nor points that carry an arrow", () => {
    const dashes = 'fill="none" stroke="red" stroke-dasharray="10" pathLength="100"';
    expect(body(svg(`<path ${dashes} d="M1 1h9"/><path ${dashes} d="M1 9h30"/>`)).match(/<path/g)).toHaveLength(2);
    const arrow = '<marker id="m" markerWidth="4" markerHeight="4"><path d="M0 0h4v4z"/></marker>';
    expect(body(svg(`${arrow}<path fill="none" stroke="red" marker-mid="url(#m)" d="M1 5h9h9h9"/>`))).toMatch(/h9[h ]9[h ]9/);
  });

  it("keeps a gradient of one colour that is half transparent", () => {
    expect(body(svg(`<linearGradient id="g"><stop stop-color="red" stop-opacity=".3"/></linearGradient>${shape('fill="url(#g)"')}`), "aggressive")).toMatch(/stop-opacity="?\.3/);
  });

  it("is never longer because of references to repeated shapes", () => {
    const source = svg(`${shape()}<path d="M20 2h3v3z"/><path d="M20 2h3v3z" transform="rotate(5)"/>`);
    expect(body(source, "aggressive")).not.toContain("xlink");
    const wave = `M1 1${"q3 9 5 2t5 3-4-7 6 6-3 4 2-5-7 3 4 4".repeat(3)}`;
    const repeated = svg([1, 2, 3, 4, 5].map((tenth) => `<path opacity=".${tenth}" d="${wave}"/>`).join(""));
    expect(body(repeated, "aggressive").length).toBeLessThan(body(repeated, "aggressive", { plugins: { ...preset("aggressive").plugins, reusePaths: false } }).length);
  });
});
