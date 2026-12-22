import { gzipSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { MAX_BYTES, readBytes, readFiles, sendToTool, takeWaiting } from "./incoming";

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><path d="M0 0h2"/></svg>';

describe("files on their way in", () => {
  it("are read whatever their encoding", () => {
    expect(readBytes("a.svg", strToU8(svg))).toEqual({ name: "a.svg", text: svg });
    expect(readBytes("a.svgz", gzipSync(strToU8(svg)))).toEqual({ name: "a.svg", text: svg });
    const wide = new Uint8Array([0xff, 0xfe, ...[...svg].flatMap((char) => [char.charCodeAt(0), 0])]);
    expect(readBytes("a.svg", wide)).toEqual({ name: "a.svg", text: svg });
  });

  it("get the namespace that markup from a web page lacks", () => {
    expect(readBytes("a.svg", strToU8('<svg viewBox="0 0 2 2"/>'))).toEqual({ name: "a.svg", text: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"/>' });
  });

  it("are told apart when they cannot be used", async () => {
    const file = (name: string, content: BlobPart) => new File([content], name);
    const read = await readFiles([file("good.svg", svg), file("prose.svg", "Once upon a time"), file("big.svg", " ".repeat(MAX_BYTES + 1))]);
    expect(read).toEqual({ files: [{ name: "good.svg", text: svg }], tooLarge: ["big.svg"], notSvg: ["prose.svg"], failed: [] });
    // Twelve kilobytes that would unpack to more than the limit
    const packed = gzipSync(new Uint8Array(MAX_BYTES + 1));
    expect(readBytes("bomb.svgz", packed)).toBe("tooLarge");
  });

  it("wait once for the tool", () => {
    sendToTool({ files: [{ name: "a.svg", text: svg }] });
    expect(takeWaiting()?.files).toHaveLength(1);
    expect(takeWaiting()).toBeNull();
  });
});
