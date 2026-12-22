import { describe, expect, it } from "vitest";
import { type ComponentOptions, componentName, toComponent } from "./components";
import { readTree } from "./tree";

const options = (change: Partial<ComponentOptions> = {}): ComponentOptions => ({ name: "Anvil", typescript: true, spreadProps: true, currentColor: false, emSize: false, ...change });
const icon = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:hw="https://heavy.example" hw:zoom="2" width="24" height="24" onload="go()"><hw:view/><!-- a note --><title>A &amp; B</title><path class="top" stroke-width="2" fill="#0B7A75" d="M4 4h16"/><script>go()</script></svg>';

describe("names", () => {
  it.each([["arrow-left.min.svg", "ArrowLeftMin"], ["24-hours.svg", "Svg24Hours"], ["été.svg", "Ete"], ["錨.svg", "SvgIcon"], ["", "SvgIcon"]])("%s", (file, name) => {
    expect(componentName(file)).toBe(name);
  });
});

describe("a React component", () => {
  it("has React's names and leaves out what React cannot use", () => {
    expect(toComponent(icon, "react", options())).toBe(`import type { SVGProps } from "react";

export function Anvil(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" {...props}>
      <title>{"A & B"}</title>
      <path className="top" strokeWidth="2" fill="#0B7A75" d="M4 4h16" />
    </svg>
  );
}

export default Anvil;
`);
  });

  it("follows the text in colour and size when asked to, except inside a mask", () => {
    const source = '<svg viewBox="0 0 4 4"><mask id="m"><path fill="#fff" d="M0 0h4v4z"/></mask><path style="fill: #f00; stroke:none" d="M0 0h1"/></svg>';
    const out = toComponent(source, "react", options({ currentColor: true, emSize: true, typescript: false, spreadProps: false }));
    expect(out).toContain('<path fill="#fff"');
    expect(out).toContain('style={{ fill: "currentColor", stroke: "none" }}');
    expect(out).toContain('      fill="currentColor"\n      width="1em"\n      height="1em"\n    >');
    expect(out).toContain("export function Anvil() {");
  });

  it("gives a file without a viewBox one before its size goes", () => {
    expect(toComponent(icon, "react", options({ emSize: true }))).toContain('viewBox="0 0 24 24"');
  });

  it("keeps blanks between words", () => {
    const out = toComponent('<svg><text x="1">Every <tspan>point</tspan> counts {1}</text><style>.a{fill:`x`}</style></svg>', "react", options());
    expect(out).toContain('<text x="1">Every <tspan>point</tspan>{" counts {1}"}</text>');
    expect(out).toContain("{`.a{fill:\\`x\\`}`}");
  });
});

describe("Vue and Svelte components", () => {
  it("keep the markup as it is", () => {
    const vue = toComponent(icon, "vue", options());
    expect(vue).toContain('<script setup lang="ts">\ndefineOptions({ name: "Anvil" });\n</script>');
    expect(vue).toContain('    <path class="top" stroke-width="2" fill="#0B7A75" d="M4 4h16" />');
    expect(vue).toContain("<title>A &amp; B</title>");
    expect(vue).not.toMatch(/onload|hw:|script>go|a note/);
    const svelte = toComponent(icon, "svelte", options());
    expect(svelte).toContain("const props: SVGAttributes<SVGSVGElement> = $props();");
    expect(svelte).toContain('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" {...props}>');
  });

  it("do not take braces and styles for their own", () => {
    const source = '<svg><style>.a{fill:red}</style><text data-a="{b}">{{ c }}</text></svg>';
    const vue = toComponent(source, "vue", options());
    expect(vue).toContain(`<component :is="'style'">\n      {{ ".a{fill:red}" }}\n    </component>`);
    expect(vue).toContain(`<text data-a="{b}">{{ '{{' }} c }}</text>`);
    const svelte = toComponent(source, "svelte", options({ spreadProps: false }));
    expect(svelte).toContain("  <style>\n    .a{fill:red}\n  </style>");
    expect(svelte).toContain('<text data-a="{"{"}b{"}"}">{"{"}{"{"} c {"}"}{"}"}</text>');
  });
});

describe("readTree", () => {
  it("reads texts with entities and CDATA", () => {
    expect(readTree("<a>x &lt; y<b/> <![CDATA[<z>]]></a>")).toEqual({ name: "a", attributes: [], children: ["x < y", { name: "b", attributes: [], children: [] }, " <z>"] });
    expect(readTree("<a>")).toBeNull();
  });
});
