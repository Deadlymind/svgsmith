import { describe, expect, it } from "vitest";
import { cssBackground, dataUri, imgTag, toUrlEncoded } from "./convert";
import { baseName, uniqueNames } from "./files";

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2">\n  <path fill="#f00" d="M0 0h2"/>\n</svg>';

describe("data URIs", () => {
  it("say the same as the file in both encodings", () => {
    const plain = decodeURIComponent(dataUri(svg, "url").slice("data:image/svg+xml,".length));
    expect(plain).toBe("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 2'><path fill='#f00' d='M0 0h2'/></svg>");
    const coded = dataUri(`${svg}<!-- größer -->`, "base64").slice("data:image/svg+xml;base64,".length);
    expect(new TextDecoder().decode(Uint8Array.from(atob(coded), (char) => char.charCodeAt(0)))).toContain("größer");
  });

  it("never close the quotes or brackets they stand in", () => {
    const tricky = `<svg><text>It's "here" (now)</text></svg>`;
    expect(toUrlEncoded(tricky)).not.toMatch(/["()]/);
    expect(cssBackground(tricky, "url")).toMatch(/^background-image: url\("[^"()]+"\);$/);
    expect(imgTag(svg, "url", 24, 12.345)).toMatch(/^<img src="[^"]+" alt="" width="24" height="12\.35">$/);
  });

  it("keep the blanks between words", () => {
    expect(decodeURIComponent(toUrlEncoded("<text>a <tspan>b</tspan> <tspan>c</tspan></text>"))).toContain("</tspan> <tspan>");
    expect(decodeURIComponent(toUrlEncoded("<text xml:space='preserve'>a  b</text>"))).toContain("a  b");
    expect(decodeURIComponent(toUrlEncoded("<foreignObject><pre>a\n  b</pre></foreignObject>"))).toContain("a\n  b");
  });
});

describe("file names", () => {
  it.each([["logo.min.svg", "logo"], ["v1.2.svg", "v1.2"], ["a/b:c.SVG", "a-b-c"], [".svg", "image"], ["drawing.svgz", "drawing"]])("%s", (name, base) => {
    expect(baseName(name)).toBe(base);
  });

  it("are numbered when they repeat, around those that already have a number", () => {
    expect(uniqueNames(["a.svg", "a.svg", "a-2.svg", "A.svg"])).toEqual(["a.svg", "a-3.svg", "a-2.svg", "A-4.svg"]);
  });
});
