import { describe, expect, it } from "vitest";
import { inherited, property, readMarkup } from "./markup";

const read = (css: string, body: string) => {
  const markup = readMarkup(`<svg xmlns="http://www.w3.org/2000/svg"><style>${css}</style>${body}</svg>`);
  if (!markup) throw new Error("Not readable");
  return markup.tags.filter((tag) => tag.name !== "style" && tag !== markup.root);
};
const fill = (css: string, body: string) => property(read(css, body)[0], "fill");

describe("rules of a <style>", () => {
  it("are found by class, name, id and attribute, the heaviest one last", () => {
    expect(fill(".cls-1{fill:none;stroke:#000}", '<path class="b cls-1"/>')).toBe("none");
    expect(fill("path{fill:red}.a{fill:blue}#x{fill:green}", '<path id="x" class="a"/>')).toBe("green");
    expect(fill(".a{fill:blue}path{fill:red}", '<path class="a"/>')).toBe("blue");
    expect(fill('[data-tone="warm"]{fill:red}', '<path data-tone="warm"/>')).toBe("red");
    expect(fill("rect.a,circle{fill:red}", '<path class="a"/>')).toBeNull();
  });

  it("follow elements inside each other", () => {
    const body = '<g class="on"><g><path/></g></g>';
    expect(property(read(".on path{fill:red}", body)[2], "fill")).toBe("red");
    expect(property(read(".on>path{fill:red}", body)[2], "fill")).toBeNull();
    expect(property(read(".on > g > path{fill:red}", body)[2], "fill")).toBe("red");
    expect(inherited(read(".on{fill:red}", body)[2], "fill")).toBe("red");
  });

  it("win over attributes and lose against style, unless they are important", () => {
    expect(fill(".a{fill:red}", '<path class="a" fill="blue"/>')).toBe("red");
    expect(fill(".a{fill:red}", '<path class="a" style="fill:blue"/>')).toBe("blue");
    expect(fill(".a{fill:red !important}.a{fill:green}", '<path class="a" style="fill:blue"/>')).toBe("red");
  });

  it("are left out while they wait for something", () => {
    expect(fill("@media print{path{fill:red}}path:hover{fill:red}@keyframes x{to{fill:red}}", "<path/>")).toBeNull();
    expect(fill('@import "a.css";/* path{fill:red} */@media print{path{fill:red}}path{fill:blue}', "<path/>")).toBe("blue");
  });

  it("may be wrapped in CDATA and hold semicolons in brackets", () => {
    expect(fill("<![CDATA[g>path{fill:red}path{fill:url(data:image/png;base64,AA==)}]]>", "<path/>")).toBe("url(data:image/png;base64,AA==)");
    expect(property(read("g&gt;path{fill:red}", "<g><path/></g>")[1], "fill")).toBe("red");
  });
});
