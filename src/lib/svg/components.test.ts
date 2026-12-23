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
    const source = '<svg viewBox="0 0 4 4"><mask id="m"><path fill="#fff" d="M0 0h4v4z"/></mask><path style="fill: #f00; stroke:none" d="M0 0h1"/><path d="M1 1h1"/></svg>';
    const out = toComponent(source, "react", options({ currentColor: true, emSize: true, typescript: false, spreadProps: false }));
    expect(out).toContain('<path fill="#fff"');
    expect(out).toContain('style={{ fill: "currentColor", stroke: "none" }}');
    expect(out).toContain('      fill="currentColor"\n      viewBox="0 0 4 4"\n      width="1em"\n      height="1em"\n    >');
    // What says nothing in a mask is black there, and black hides.
    expect(out).toContain('<mask fill="#000" id="m">');
    expect(out).toContain("export function Anvil() {");
  });

  it("gives a file without a viewBox one before its size goes", () => {
    expect(toComponent(icon, "react", options({ emSize: true }))).toContain('viewBox="0 0 24 24"');
  });

  it("keeps blanks between words", () => {
    const out = toComponent('<svg><text x="1">Every <tspan>point</tspan> counts {1}</text><style>.a{fill:`x`}</style></svg>', "react", options());
    expect(out).toContain('<text x="1">Every <tspan>point</tspan>{" counts {1}"}</text>');
    expect(out).toContain("{`.Anvil-a{fill:\\`x\\`}`}");
  });

  const jsx = (body: string, root = "") => toComponent(`<svg xmlns="http://www.w3.org/2000/svg"${root}>${body}</svg>`, "react", options({ typescript: false, spreadProps: false }));

  it("never shares a name with another one on the page", () => {
    const out = jsx('<style>path{r:1}.b{fill:url(#a)}</style><linearGradient id="a"/><path class="b" fill="url(#a)" d="M0 0"/><g id="logo"/>');
    expect(out).toContain('<svg xmlns="http://www.w3.org/2000/svg" data-svg="Anvil">');
    expect(out).toContain('{`:where([data-svg="Anvil"]) path{r:1}.Anvil-b{fill:url(#Anvil-a)}`}');
    expect(out).toContain('<linearGradient id="Anvil-a" />');
    expect(out).toContain('<path className="Anvil-b" fill="url(#Anvil-a)" d="M0 0" />');
    // Nothing in the file asks for this one, so it is there for somebody else.
    expect(out).toContain('<g id="logo" />');
  });

  it("says what React's types do not know in another way", () => {
    expect(jsx('<g transform-origin="1 -2.5 " style="--a: 1; fill: url(data:a;b); -inkscape-stroke: none" tabindex="0"/>')).toContain('      <g\n        tabIndex={0}\n        style={{ ...{ "--a": "1" }, transformOrigin: "1px -2.5px", fill: "url(data:a;b)" }}\n      />');
    expect(jsx('<path stroke-linecap="null" stroke-linejoin="round" side="left"/>')).toContain('<path strokeLinejoin="round" {...{ strokeLinecap: "null", side: "left" }} />');
    expect(jsx('<a href="#x" stroke-width="2" rel="me"><g/></a>')).toContain('<a href="#x" rel="me" {...{ strokeWidth: "2" }}>');
  });

  it("takes HTML as it is", () => {
    const html = '<foreignObject width="9"><div xmlns="http://www.w3.org/1999/xhtml" class="a"><b>One</b> <i>two</i><br/><input checked="checked"/><p/><style>a &gt; b{}</style></div></foreignObject>';
    expect(jsx(html)).toContain('__html: "<div class=\\"a\\"><b>One</b> <i>two</i><br><input checked=\\"checked\\"><p></p><style>:where([data-svg=\\"Anvil\\"]) a > b{}</style></div>" }}');
  });

  it("does not let a file reach for what only React may use", () => {
    expect(jsx('<g dangerouslySetInnerHTML="x" ref="y" key="z" id="i"/>')).toContain('<g id="i" />');
  });
});

describe("blanks that count", () => {
  const source = '<svg xmlns="http://www.w3.org/2000/svg"><text xml:space="preserve">a  b <tspan> c</tspan></text><text><tspan>d </tspan><tspan>e</tspan></text></svg>';
  it.each([
    ["react", '<text xmlSpace="preserve">{"a  b "}<tspan>{" c"}</tspan></text>', "<text><tspan>d </tspan><tspan>e</tspan></text>"],
    ["vue", '<text xml:space="preserve">{{ "a  b " }}<tspan>{{ " c" }}</tspan></text>', "<text><tspan>d </tspan><tspan>e</tspan></text>"],
    ["svelte", '<text xml:space="preserve">{"a  b "}<tspan>{" c"}</tspan></text>', '<text><tspan>{"d "}</tspan><tspan>e</tspan></text>'],
  ] as const)("stay in %s", (framework, exact, plain) => {
    const out = toComponent(source, framework, options());
    expect(out).toContain(exact);
    expect(out).toContain(plain);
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
    expect(vue).toContain(`<component :is="'style'">\n      {{ ".Anvil-a{fill:red}" }}\n    </component>`);
    expect(vue).toContain(`<text data-a="{b}">{{ '{{' }} c }}</text>`);
    const svelte = toComponent(source, "svelte", options({ spreadProps: false }));
    expect(svelte).toContain("  <style>\n    .Anvil-a{fill:red}\n  </style>");
    expect(svelte).toContain('<text data-a="{"{"}b{"}"}">{"{"}{"{"} c {"}"}{"}"}</text>');
  });
});

describe("readTree", () => {
  it("reads texts with entities and CDATA", () => {
    expect(readTree("<a>x &lt; y<b/> <![CDATA[<z>]]></a>")).toEqual({ name: "a", attributes: [], children: ["x < y", { name: "b", attributes: [], children: [] }, " <z>"] });
    expect(readTree("<a>")).toBeNull();
  });
});
