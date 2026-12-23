import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { measure } from "./weigh";

describe("measure", () => {
  it("counts bytes, not letters", async () => {
    // Two bytes for the ü, three for the euro sign, four for the hammer.
    expect((await measure("aü€\u{1f528}")).raw).toBe(10);
  });

  it("packs as a web server does", async () => {
    const text = Array.from({ length: 400 }, (_, at) => `<path d="M${at * 7} ${at % 13}h${at % 5}v3z"/>`).join("");
    expect((await measure(text)).gzip).toBe(gzipSync(text).length);
  });
});
