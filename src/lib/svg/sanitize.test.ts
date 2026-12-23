import { describe, expect, it } from "vitest";
import { UNSAFE_MARKUP } from "./samples";
import { cleanCss, describeReport, unsafeParts } from "./sanitize";

const struck = (source: string) => unsafeParts(source).map(({ from, to, kind }) => `${kind}: ${source.slice(from, to)}`);

describe("what is struck out", () => {
  it("is everything the hostile sample tries", () => {
    expect(struck(UNSAFE_MARKUP).map((part) => part.slice(0, 26))).toEqual([
      'handlers: onload="window._',
      'external: @import url("htt',
      "scripts: <script>window.__",
      'external: href="https://ex',
      'external: xlink:href="http',
      'handlers: onclick="window.',
      'scripts: href="javascript:',
    ]);
  });

  it("follows the tricks that hide it", () => {
    expect(struck('<svg><a href=" java\nscript:x()"/></svg>')).toHaveLength(1);
    expect(struck('<svg><set attributeName="xlink:href" to="javascript:x()"/></svg>')).toEqual(['scripts: <set attributeName="xlink:href" to="javascript:x()"/>']);
    expect(struck('<svg><path fill="u\\72l(https://a.invalid/#b)"/></svg>')).toHaveLength(1);
    expect(struck('<svg><path style="fill:url(https://a.invalid/#b)"/></svg>')).toHaveLength(1);
    expect(struck('<svg><style>.a{fill:url("https://a.invalid/x")}</style></svg>')).toEqual(['external: url("https://a.invalid/x")']);
  });

  it("is nothing that belongs to a drawing", () => {
    expect(struck('<svg xmlns:xlink="http://www.w3.org/1999/xlink"><a href="https://example.invalid/"><use xlink:href="#a" fill="url(#g)" style="filter:url(#f)"/></a><image href="data:image/png;base64,AA=="/></svg>')).toEqual([]);
  });

  it("is no link that somebody would have to follow, and nothing that is written into the file itself", () => {
    expect(struck('<svg><a href="notes.html"/><a xlink:href="ftp://example.invalid/a"/><a href="data:text/html,x"/></svg>')).toEqual(['scripts: href="data:text/html,x"']);
    expect(struck('<svg><image href="data:image/x-png;base64,AA=="/><image xlink:href="data:;base64,AA=="/><style>@font-face{src:url(data:application/octet-stream;base64,AA==)}</style></svg>')).toEqual([]);
    expect(struck('<svg><style>@namespace svg url(http://www.w3.org/2000/svg);svg|path{fill:red}</style></svg>')).toEqual([]);
  });

  it("ends where the rule ends", () => {
    expect(struck('<svg><style>@import url("https://a.invalid/css2?family=Inter:wght@400;700&amp;display=swap");.a{fill:red}</style></svg>')).toEqual([
      'external: @import url("https://a.invalid/css2?family=Inter:wght@400;700&amp;display=swap");',
    ]);
    expect(struck('<svg><style>.a{mask-image:image-set("https://a.invalid/a.png" 1x, "data:image/png;base64,AA==" 2x)}</style></svg>')).toHaveLength(1);
  });

  it("is counted in words", () => {
    expect(describeReport({ scripts: 2, handlers: 1, external: 0 })).toBe("2 scripts or embedded documents, 1 event handler");
  });
});

describe("a style sheet without what comes from outside", () => {
  const cleaned = (css: string) => {
    const report = { scripts: 0, handlers: 0, external: 0 };
    return [cleanCss(css, report), report.external];
  };

  it("paints as it did where the address could not be reached", () => {
    // A shape without any fill would turn black.
    expect(cleaned(".a{fill:url(https://a.invalid/b.svg#g)}")).toEqual([".a{fill:none}", 1]);
    expect(cleaned('.a{stroke : url("https://a.invalid/b.svg#g") #f00 !important;fill:url(#here) blue}')).toEqual([".a{stroke : #f00!important;fill:url(#here) blue}", 1]);
  });

  it("keeps the rules around it", () => {
    expect(cleaned("@import 'https://a.invalid/a;b.css' screen;.a{fill:red}")).toEqual([".a{fill:red}", 1]);
    expect(cleaned('.a{background:-webkit-image-set("https://a.invalid/a.png" 1x)}.b{fill:red}')).toEqual([".a{background:none}.b{fill:red}", 1]);
    expect(cleaned('.a{background:image-set("data:image/png;base64,AA==" type("image/png"))}')[1]).toBe(0);
  });
});
