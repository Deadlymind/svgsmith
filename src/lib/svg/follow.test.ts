import { describe, expect, it } from "vitest";
import { followText, inThePicture, onlyColour } from "./follow";
import { applyChanges, attribute, readMarkup } from "./markup";

const read = (body: string, root = "") => {
  const markup = readMarkup(`<svg xmlns="http://www.w3.org/2000/svg"${root}>${body}</svg>`);
  if (!markup) throw new Error("Not read");
  return markup;
};
const following = (body: string, root = "") => {
  const markup = read(body, root);
  return applyChanges(markup.source, followText(markup)).replace(/ xmlns="[^"]*"|<\/svg>$/g, "");
};

describe("onlyColour", () => {
  it.each([
    ["#000000 where nothing is said", '<path d="M0 0h1"/>', "#000000"],
    ["one colour, written in different ways", '<path fill="#F00"/><path fill="none" stroke="rgb(255, 0, 0)"/>', "#ff0000"],
    ["the text's own", '<path fill="currentColor"/>', "currentcolor"],
    ["none of several", '<path fill="#f00"/><path fill="#00f"/>', null],
    ["none with a gradient", '<path fill="url(#a)"/>', null],
    ["none with a picture", '<image href="data:image/png;base64,"/>', null],
    ["one, whatever a mask or a hidden layer says", '<mask id="m"><rect fill="#fff"/></mask><g display="none"><path fill="#0f0"/></g><path fill="#123456" mask="url(#m)"/>', "#123456"],
    ["what a <use> hands down", '<defs><path id="a" d="M0 0h1"/></defs><use href="#a" fill="#00f"/><use href="#a" fill="#f00"/>', null],
  ])("finds %s", (_, body, colour) => {
    expect(onlyColour(read(body))).toBe(colour);
  });
});

describe("followText", () => {
  it("changes what paints and leaves the rest", () => {
    expect(following('<path fill="#f00" stroke="none" style="stroke: #00f !important; fill-rule: evenodd"/>')).toBe('<svg><path fill="currentColor" stroke="none" style="stroke: currentColor!important; fill-rule: evenodd"/>');
    expect(following("<style>.a{fill:red}.b{fill:#0f08}</style>", ' fill="none"')).toBe('<svg fill="none"><style>.a{fill:red}.b{fill:currentColor;fill-opacity:0.53}</style>');
  });

  it("names the colour once for all shapes that say nothing about theirs", () => {
    expect(following('<path d="M0 0h1"/><path fill="#f00" d="M0 0h1"/>')).toBe('<svg fill="currentColor"><path d="M0 0h1"/><path fill="currentColor" d="M0 0h1"/>');
    // A line has no inside, and in a clip path no colour shows.
    expect(following('<clipPath id="c"><path d="M0 0h1"/></clipPath><line stroke="#f00" x2="1"/>')).toBe('<svg><clipPath id="c"><path d="M0 0h1"/></clipPath><line stroke="currentColor" x2="1"/>');
  });

  it("keeps the black and white of a mask, wherever it comes from", () => {
    // The shape says nothing: it is black there, and black hides.
    expect(following('<mask id="m"><path d="M0 0h1"/><path fill="#fff" d="M0 0h1"/></mask>')).toBe('<svg><mask fill="#000" id="m"><path d="M0 0h1"/><path fill="#fff" d="M0 0h1"/></mask>');
    expect(following('<style>.a{fill:#fff}</style><mask id="m"><path class="a"/></mask>')).toContain('<path style="fill:#fff" class="a"/>');
  });
});

describe("inThePicture", () => {
  it("leaves out what nobody sees", () => {
    const { tags, ...rest } = read(
      '<style id="css"/><metadata><g id="data"/></metadata><defs><linearGradient id="unused"><stop id="s1"/></linearGradient><linearGradient id="used" href="#base"/><linearGradient id="base"><stop id="s2"/></linearGradient><path id="copied" stroke="url(#used)"/></defs><g id="guides" display="none"><path id="guide"/></g><mask id="m"><path id="white"/></mask><g id="layer" mask="url(#m)"><use id="copy" href="#copied"/></g>',
    );
    const found = inThePicture({ tags, ...rest });
    expect(tags.filter((tag) => found.has(tag.index)).flatMap((tag) => attribute(tag, "id") ?? [])).toEqual(["css", "used", "base", "s2", "copied", "layer", "copy"]);
  });

  it("counts everything in a collection of symbols", () => {
    const markup = read('<symbol id="a"><path fill="#f00"/></symbol>');
    expect(inThePicture(markup).size).toBe(markup.tags.length);
  });
});
