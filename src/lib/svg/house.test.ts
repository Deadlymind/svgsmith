import { describe, expect, it } from "vitest";
import { moveIn, plainNames } from "./house";
import { applyChanges, readMarkup } from "./markup";

const house = { prefix: "x--", root: "symbol", finds: "#x", id: "x", all: true };
const moved = (body: string, root = "", home: Partial<typeof house> = {}) => {
  const source = `<svg${root}>${body}</svg>`;
  const markup = readMarkup(source);
  if (!markup) throw new Error("not readable");
  return applyChanges(source, moveIn(markup, { ...house, ...home }).changes).replace(/^<svg[^>]*>|<\/svg>$/g, "");
};
const css = (sheet: string, rest = "", root = "") => /<style>([\s\S]*)<\/style>/.exec(moved(`<style>${sheet}</style>${rest}`, root))?.[1];

describe("rules that move into a sheet with others", () => {
  it.each([
    ["path{r:1}", ":where(#x) path{r:1}"],
    ["svg path{r:1}", "symbol:where(#x) path{r:1}"],
    ["svg&gt;g&gt;path{r:1}", "symbol:where(#x)>g>path{r:1}"],
    ["svg.big .a{r:1}", "symbol:where(#x).x--big .x--a{r:1}"],
    [":root{--c:red}", ":where(#x):not(._){--c:red}"],
    [":root rect{r:1}", ":where(#x):not(._) rect{r:1}"],
    ["*{r:1}", ":where(#x),:where(#x) *{r:1}"],
    ["[fill]{r:1}", "[fill]:where(#x),:where(#x) [fill]{r:1}"],
    [":not(.a){r:1}", ":not(.x--a):where(#x),:where(#x) :not(.x--a){r:1}"],
    ["path:nth-child(2){r:1}", ":where(#x) path:nth-child(2){r:1}"],
    ["#Layer_1 path{r:1}", "#x path{r:1}"],
    [".a\\:b,.c{r:1}", ".x--a\\:b,.x--c{r:1}"],
    ["g{path{r:1}&amp;:hover{r:2}}", ":where(#x) g{path{r:1}&amp;:hover{r:2}}"],
    ["@media (width&gt;9px){path{r:1}}", "@media (width>9px){:where(#x) path{r:1}}"],
    ["@font-face{src:url(data:a;b)}", "@font-face{src:url(data:a;b)}"],
  ])("%s", (before, after) => {
    expect(css(before, "", ' id="Layer_1" class="big"')).toBe(after);
  });

  it("reach an <svg> inside the drawing as well", () => {
    expect(css("svg path{r:1}", "<svg/>")).toBe("symbol:where(#x) path,:where(#x) svg path{r:1}");
  });

  it("take the names of motions and fonts along", () => {
    expect(css("@keyframes turn{to{r:1}}.a{animation:turn 1s,turning 2s}")).toBe("@keyframes x--turn{to{r:1}}.x--a{animation:x--turn 1s,turning 2s}");
    const font = '<style>@font-face{font-family:"In";src:url(data:x)}.a{font-family:"In",Inter}.b{font:bold 14px/1.2 In, serif}</style><text font-family="In, Arial" style="font-family:Inter">a</text>';
    expect(moved(font)).toBe('<style>@font-face{font-family:"x--In";src:url(data:x)}.x--a{font-family:"x--In",Inter}.x--b{font:bold 14px/1.2 x--In, serif}</style><text font-family="x--In, Arial" style="font-family:Inter">a</text>');
  });
});

describe("ids that move", () => {
  it("are followed by everything that refers to them", () => {
    expect(moved('<g id="a b"/><use href="#a%20b"/><path id="p" fill="url( \'#a b\' )" style="mask:url(#p )"/>')).toBe('<g id="x--a b"/><use href="#x--a b"/><path id="x--p" fill="url(\'#x--a b\')" style="mask:url(#x--p)"/>');
    expect(moved('<a id="go"/><animate id="b-1" begin="go.click; b-1.end+0.5s"/><set attributeName="href" to="#go"/><set attributeName="fill" to="#gogo"/><g aria-labelledby="go none"/>')).toBe('<a id="x--go"/><animate id="x--b-1" begin="x--go.click; x--b-1.end+0.5s"/><set attributeName="href" to="#x--go"/><set attributeName="fill" to="#gogo"/><g aria-labelledby="x--go none"/>');
  });

  it("only change where something in the file asks for them, if so wished", () => {
    expect(moved('<g id="logo"/><path id="p"/><use href="#p"/>', "", { all: false })).toBe('<g id="logo"/><path id="x--p"/><use href="#x--p"/>');
  });
});

describe("plainNames", () => {
  it("takes the prefix of SVG away", () => {
    const plain = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg" width="1"><g><path/></g></svg>';
    expect(plainNames('<s:svg xmlns:s="http://www.w3.org/2000/svg" width="1"><s:g><s:path/></s:g></s:svg>')).toBe(plain);
    expect(plainNames(plain)).toBe(plain);
  });
});
