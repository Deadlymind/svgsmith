import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "@/i18n";
import { type Row, savingsSummaries } from "./summary";

afterEach(() => setDictionary("en", {}));

const nothing = { symbol: 0, shape: 0, text: 0, image: 0, link: 0, title: 0 };
const rows: Row[] = [
  { name: "a, b.svg", result: { before: { raw: 1000, gzip: 500 }, after: { raw: 400, gzip: 300 }, removed: { scripts: 1, handlers: 0, external: 0 }, taken: { ...nothing, shape: 2, title: 1 } }, verdict: "yes" },
  { name: "=1+1.svg", result: { before: { raw: 100, gzip: 90 }, after: { raw: 110, gzip: 95 }, removed: { scripts: 0, handlers: 0, external: 0 }, taken: nothing }, verdict: "no" },
  { name: "broken.svg", result: null, verdict: "not checked" },
];

describe("the table in the ZIP", () => {
  it("lists every file, and adds up those that worked", () => {
    const [{ data }] = savingsSummaries(rows);
    expect(data.split("\n")).toEqual([
      "file,original bytes,optimised bytes,saved %,original gzip bytes,optimised gzip bytes,looks the same,removed",
      '"a, b.svg",1000,400,60,500,300,yes,"1 script or embedded document, 2 hidden shapes, 1 title"',
      "'=1+1.svg,100,110,-10,90,95,no,",
      "broken.svg,,,,,,,skipped: could not be optimised",
      "TOTAL,1100,510,53.6,,,,",
      "",
    ]);
  });

  it("comes a second time in the language of the page", () => {
    setDictionary("de", { yes: "ja", file: "Datei" });
    const files = savingsSummaries(rows);
    expect(files.map(({ name }) => name)).toEqual(["savings-summary.csv", "savings-summary.de.csv"]);
    expect(files[1].data).toMatch(/^\uFEFFDatei,/);
    expect(files[1].data).toContain(",ja,");
    expect(files[0].data).toContain(",yes,");
  });
});
