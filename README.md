![An iron-plated rhinoceros on drafting film with all its points visible. A ruler below it sets the decimals to 2, and beside it runs its path data: 3,445 bytes instead of 10,293.](.github/screenshot.jpg)

# SVGSmith

**[svgsmith.deadlymind.com](https://svgsmith.deadlymind.com)**

SVGSmith makes SVG files smaller and shows what that costs the picture. Every step is weighed, every pixel that changes is marked, and every point of the drawing can be dragged.

It is one of the free tools in [Loadout](https://deadlymind.com/en/loadout). It runs in the browser, in English and 19 other languages, and works offline after the first visit.

## What it does

- **Optimises** with [SVGO](https://github.com/svg/svgo): 46 steps, each with a plain explanation, three presets, and zero to eight decimals. You see how many bytes every single step took off, and one click switches it off. "Find the fewest decimals" looks for the coarsest rounding at which no pixel changes visibly. Animated files keep moving: the steps that would stop them are left out, and the page says why.
- **Compares** the result with the original after every change: in the drawing itself, with a slider, side by side, or as a difference view. The ruler for the decimals marks every stop that changes pixels. If the two look different, "Find the cause" tries the decimals and the steps one by one until it knows which it was.
- **Says what is gone.** Hidden shapes, texts, links, titles and symbols that a step took out are counted beside the drawing, and one click puts them back.
- **Edits points.** Choose a shape, drag its points and handles, type an exact position, add a point or delete it. Everything also works with the keyboard and with a finger.
- **Edits the rest**: replace a colour everywhere, switch to `currentColor`, crop, add padding, flip, rotate, change the width of the lines, or write a title and description for screen readers. The code can be edited as well. Every change can be undone.
- **Checks a set of icons.** It compares the viewBox, the lines, their ends and corners, the colours and how much of the box each icon fills. What most files have in common is the rule, and one click brings the others into line.
- **Joins icons into a sprite**, one `<symbol>` for each file, with a preview and the lines that put an icon on a page.
- **Exports** SVG, PNG, JPEG, WebP, a favicon set, a component for React, Vue or Svelte, an Android VectorDrawable, a CSS background, an `<img>` tag or a data URI. Many files leave together as a ZIP with a list of the savings.

It does not turn photographs into drawings, and it cannot convert text into outlines. Text, bitmap images and copies made with `<use>` have no points to drag; they are edited in the code. One file may be up to 12 MB.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/svgsmith/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works. Settings that were chosen in the classic design are taken over here; this design keeps its own and never changes those.

## Privacy

Files are opened, read and saved by the page itself. There is no upload, no account, no tracking and no server that could receive a drawing. Your work is kept in the storage of your browser, and the privacy page has a button that deletes it.

An SVG file can contain scripts and links to other servers. SVGSmith never puts a file into its own page: it is shown through an image element, where browsers run nothing and load nothing, and read by a parser that does not execute it. What is dangerous is removed from the download as well, and the page says what it was.

## How it works

Everything about SVG lives in [`src/lib/svg`](src/lib/svg), as plain functions with tests.

- **Weighing the steps.** Running the optimiser again for every step would be slow. Instead a small scale stands between any two plugins of SVGO and works out how long the file would be if it were written down at that moment. The steps add up to the whole saving, to the byte ([`optimize.ts`](src/lib/svg/optimize.ts)).
- **Points.** Path data is read with all its shorthands: relative commands, reflected handles, arcs, numbers that run into each other. Dragging a point rewrites the one shape it belongs to and leaves the rest of the file as it was, including comments and line breaks ([`path.ts`](src/lib/svg/path.ts), [`drawing.ts`](src/lib/svg/drawing.ts), [`markup.ts`](src/lib/svg/markup.ts)).
- **Rounding only what is a coordinate.** Given to SVGO as a global option, zero decimals also round the opacity, and a layer at 40 % disappears. Here the precision reaches the coordinates only.
- **Files that SVGO breaks.** It judges a shape by the place where it stands and by the first moment of the drawing. A loading animation whose dots fade in comes out empty, a rule such as `path:nth-child(2)` paints another shape once groups are merged, a sheet of symbols that shows nothing by itself is deleted, and half circles drift after rounding. [`traits.ts`](src/lib/svg/traits.ts) recognises such files and leaves out the steps that would hurt them, [`recipe.ts`](src/lib/svg/recipe.ts) replaces or corrects steps, and [`steady.ts`](src/lib/svg/steady.ts) puts back what rounding has moved. All of this was tried on some 1,500 drawings that were rendered before and after.
- **The pixel check** draws both versions 960 pixels wide and compares them. Differences in the soft edge of a line are told apart from a shape that moved or a small one that is gone ([`pixels.ts`](src/lib/svg/pixels.ts)).
- **Nothing holds up the page.** The optimiser runs in a worker. The other files, the stops of the ruler and the steps that are only tried out wait in a second one, behind the file on the bench ([`background.ts`](src/lib/svg/background.ts)).
- **Nothing is staged.** The weights on the home page and in the FAQ come from the optimiser itself, which runs while the site is built. Touch the drawing and the same code goes on in your browser.

The rest is a static site: Next.js, React and TypeScript, with SVGO for the optimising and fflate for ZIP files.

## Development

You need Node.js 26 and npm 12.

```sh
npm ci
npm run dev      # http://localhost:3000
npm run check    # lint, types, unit tests and the static build in out/
npm run e2e      # browser tests against that build
```

`src/lib/svg` is the engine, `src/components/tool` the workspace, `src/components/home` the first page, `src/components/parts` what both share, and `src/kit` is shared with the other Loadout apps. The address `/optimize/?sample=1` opens the samples. Every push is checked on GitHub; both designs are published from `main`.
