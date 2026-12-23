import { readFileSync } from "node:fs";
import { optimize } from "svgo";
import { describe, expect, it } from "vitest";
import { bytesOf, run } from "./optimize";
import { DEFAULT_SETTINGS, PLUGINS, PRESETS, type Settings } from "./plugins";
import { traitsOf } from "./traits";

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
    expect(traitsOf(source).editors).toEqual(["https://draw.example/7"]);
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

  it("keeps shapes that a rule names by their element", () => {
    const source = '<svg xmlns="http://www.w3.org/2000/svg"><style>rect{fill:red}ellipse{fill:#00f}</style><rect width="6" height="6"/><rect x="9" width="6" height="6"/><ellipse cx="5" cy="15" rx="3" ry="3"/><ellipse cx="15" cy="15" rx="3" ry="3"/></svg>';
    const { output, left } = run(optimize, source, balanced());
    expect(output).toContain("rect{fill:red}ellipse{fill:#00f}");
    expect([output.match(/<rect/g)?.length, output.match(/<ellipse/g)?.length]).toEqual([2, 2]);
    expect(left).toEqual([["convertShapeToPath", "rules"], ["convertEllipseToCircle", "rules"]]);
    expect(run(optimize, source.replace("rect{", ".rect{").replace("ellipse{", ".g,.path{"), balanced()).left).toEqual([]);
  });

  it("does not stop an animation", () => {
    const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`;
    const out = (body: string) => run(optimize, svg(body), balanced());
    // Invisible at the first moment, and the second bar has no height yet.
    expect(out('<circle cx="4" cy="12" r="3" opacity="0"><animate attributeName="opacity" values="0;1;0" dur="1s"/></circle>').output).toContain('<circle cx="4" cy="12" r="3" opacity="0"><animate');
    expect(out('<rect x="2" y="6" width="4" height="0"><animate attributeName="height" values="0;12" dur="1s"/></rect>').output).toContain('<rect width="4" height="0"');
    const css = out('<style>.d{opacity:0;animation:in 1s infinite}@keyframes in{to{opacity:1}}</style><circle class="d" cx="4" cy="12" r="3"/><circle class="d" cx="12" cy="12" r="3"/>');
    expect(css.output.match(/<circle/g)).toHaveLength(2);
    expect(css.moving).toBe(true);
    // Both ends of a changing outline keep the same commands.
    const morph = 'd="M 2 2 L 10 2 L 10 10 Z"';
    expect(out(`<path ${morph}><animate attributeName="d" to="M 4 4 L 12 2 L 10 10 Z" dur="1s"/></path>`).output).toContain(morph);
    expect(out('<path d="M 2 2 L 10 2"/>')).toMatchObject({ moving: false, left: [] });
  });

  it("does not round opacity or lose links", () => {
    const source = '<svg xmlns="http://www.w3.org/2000/svg"><a href="https://a.example/"><path opacity=".4" stroke-width="1.25" stroke="red" d="M1.4 1.4h7.3"/></a></svg>';
    const { output } = run(optimize, source, balanced({ precision: 0 }));
    expect(output).toContain('href="https://a.example/"');
    expect(output).toContain('opacity=".4"');
    expect(output).toContain('stroke-width="1.25"');
  });
});
