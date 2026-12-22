import { describe, expect, it } from "vitest";
import { UNSAFE_MARKUP } from "./samples";
import { describeReport, unsafeParts } from "./sanitize";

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

  it("is counted in words", () => {
    expect(describeReport({ scripts: 2, handlers: 1, external: 0 })).toBe("2 scripts or embedded documents, 1 event handler");
  });
});
