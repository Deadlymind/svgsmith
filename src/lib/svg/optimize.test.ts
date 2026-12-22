import { readFileSync } from "node:fs";
import { optimize } from "svgo";
import { describe, expect, it } from "vitest";
import { bytesOf, hintsOf, run } from "./optimize";
import { DEFAULT_SETTINGS, PLUGINS, PRESETS, type Settings } from "./plugins";

const samples = ["rhinoceros", "forge-at-night"].map((name) => readFileSync(`public/samples/${name}.svg`, "utf8"));
const balanced = (change: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...change });
const all: Settings = balanced({ plugins: Object.fromEntries(PLUGINS.map(({ id }) => [id, id !== "removeXMLNS" && id !== "removeStyleElement"])) });
const total = (source: string, settings: Settings) => {
  const { output, steps } = run(optimize, source, settings);
  return { output, sum: steps.reduce((sum, step) => sum + step.saved, 0), really: bytesOf(source) - bytesOf(output) };
};

describe("bytesOf", () => {
  it.each(["plain", "Größe", "日本語", "🦏 and 𝒳", ""])("counts what a saved file weighs: %s", (text) => {
    expect(bytesOf(text)).toBe(new TextEncoder().encode(text).length);
  });
});

describe("the steps of a run", () => {
  it("add up to exactly what the file lost, with every preset", () => {
    for (const source of samples) {
      for (const { settings } of [...PRESETS, { settings: all }, { settings: balanced({ pretty: true }) }, { settings: balanced({ multipass: false }) }]) {
        const { sum, really } = total(source, settings);
        expect(sum).toBe(really);
      }
    }
  });

  it("agree with SVGO's own printer about entities, CDATA, comments and other alphabets", () => {
    const source = `<?xml version="1.0"?><!-- „größer“ & --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><title>A &amp; B's "ß" &lt;1&gt;</title><style><![CDATA[a > b { fill: red }]]></style><text x="1" data-a="&quot;&amp;&lt;'"> 日本 <tspan>x</tspan> y </text><path d="M1 1h7"/></svg>`;
    const { sum, really } = total(source, balanced({ plugins: { sortAttrs: true } }));
    expect(sum).toBe(really);
  });

  it("change when one of them is switched off", () => {
    const { steps } = run(optimize, samples[0], balanced());
    const paths = steps.find((step) => step.id === "convertPathData");
    expect(paths?.saved).toBeGreaterThan(1000);
    const without = run(optimize, samples[0], balanced({ plugins: { ...DEFAULT_SETTINGS.plugins, convertPathData: false } }));
    expect(without.steps.some((step) => step.id === "convertPathData")).toBe(false);
    expect(without.output.length).toBeGreaterThan(run(optimize, samples[0], balanced()).output.length + 1000);
  });
});

describe("what a file tells about itself", () => {
  it("finds drawing programs SVGO does not know", () => {
    const source = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:own="https://draw.example/7" xmlns:xlink="http://www.w3.org/1999/xlink" own:zoom="3"><own:view/><path d="M1 1h7"/></svg>';
    expect(hintsOf(source).editors).toEqual(["https://draw.example/7"]);
    expect(run(optimize, source, balanced()).output).toBe('<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1h7"/></svg>');
    // The switch that is meant for it keeps it as well.
    expect(run(optimize, source, balanced({ plugins: { ...DEFAULT_SETTINGS.plugins, removeEditorsNSData: false } })).output).toContain("own:view");
  });

  it("keeps ids that name the drawing and rules for hovering", () => {
    const named = '<svg xmlns="http://www.w3.org/2000/svg" aria-labelledby="name"><title id="name">Anvil</title><path id="other" d="M1 1h7"/></svg>';
    const { output } = run(optimize, named, balanced());
    expect(output).toContain('id="name"');
    expect(output).not.toContain("other");
    const hover = '<svg xmlns="http://www.w3.org/2000/svg"><style>.a{fill:red}.a:hover{fill:blue}</style><path class="a" d="M1 1h7v7z"/></svg>';
    expect(run(optimize, hover, balanced()).output).toContain(".a:hover");
    expect(run(optimize, hover, balanced()).output).toContain('class="a"');
  });

  it("does not round opacity or lose links", () => {
    const source = '<svg xmlns="http://www.w3.org/2000/svg"><a href="https://a.example/"><path opacity=".4" stroke-width="1.25" stroke="red" d="M1.4 1.4h7.3"/></a></svg>';
    const { output } = run(optimize, source, balanced({ precision: 0 }));
    expect(output).toContain('href="https://a.example/"');
    expect(output).toContain('opacity=".4"');
    expect(output).toContain('stroke-width="1.25"');
  });
});
