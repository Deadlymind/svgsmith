import { locale } from "@/i18n";
import { SMITHY } from "./icon-set";
import type { Incoming } from "./incoming";
import { sampleCopy } from "./sample-copy";

export type Sample = {
  id: string;
  label: string;
  hint: string;
  /** Where the file is, or the files themselves. */
  from: string | Incoming[];
};

/**
 * A deliberately hostile file, kept as a string rather than a file under /samples so that it is
 * never served as a document of its own. It carries a script, two event handlers, a remote
 * image, an external <use> target and a CSS import. None of it runs or loads inside SVGSmith,
 * and the "Strip scripts and external references" clean-up removes all of it from the output.
 */
export const UNSAFE_MARKUP = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="240" height="160" viewBox="0 0 240 160" onload="window.__svgsmithProbe = 'onload ran'">
  <title>Untrusted example</title>
  <style>
    @import url("https://example.invalid/tracker.css");
    .card { fill: #fff7ed; stroke: #f97316; stroke-width: 3; }
    .label { font: 600 15px sans-serif; fill: #7c2d12; }
  </style>
  <script>window.__svgsmithProbe = "script ran";</script>
  <rect class="card" x="8" y="8" width="224" height="144" rx="14"/>
  <image href="https://example.invalid/pixel.png?from=svgsmith-sample" x="20" y="20" width="1" height="1"/>
  <use xlink:href="https://example.invalid/sprite.svg#icon" x="180" y="20"/>
  <path d="M120 34 172 122H68Z" fill="#fb923c" stroke="#7c2d12" stroke-width="5" stroke-linejoin="round" onclick="window.__svgsmithProbe = 'onclick ran'"/>
  <path d="M120 64v30" stroke="#7c2d12" stroke-width="7" stroke-linecap="round"/>
  <circle cx="120" cy="108" r="4.5" fill="#7c2d12"/>
  <a href="javascript:window.__svgsmithProbe='link ran'"><text class="label" x="120" y="144" text-anchor="middle">Scripts inside</text></a>
</svg>
`;

const RHINOCEROS = "/samples/rhinoceros.svg";

export const SAMPLES: Sample[] = [
  { id: "rhinoceros", label: "Rhinoceros", hint: "Riveted plates, exported by a wasteful drawing program", from: RHINOCEROS },
  { id: "smithy", label: "Smithy icons", hint: "A set of twelve in which four do not match", from: SMITHY.map(({ name, svg }) => ({ name, text: svg })) },
  { id: "forge", label: "Forge at night", hint: "Illustration with gradients and a few hundred shapes", from: "/samples/forge-at-night.svg" },
  { id: "hammer", label: "Hammer at work", hint: "Animated, with sparks that are invisible at first", from: "/samples/hammer-at-work.svg" },
  { id: "badge", label: "Anvil badge", hint: "Logo exported from an editor: metadata, IDs, long decimals", from: "/samples/anvil-badge.svg" },
  { id: "pen", label: "Pen tool icon", hint: "24 px stroke icon styled with CSS classes", from: "/samples/pen-tool-icon.svg" },
  { id: "untrusted", label: "Untrusted example", hint: "Carries a script, event handlers and remote references", from: [{ name: "untrusted-example.svg", text: UNSAFE_MARKUP }] },
];

/** The files of a sample, with their titles and labels in the language of the page. */
export async function loadSample({ from }: Sample): Promise<Incoming[]> {
  if (typeof from !== "string") return from.map(({ name, text }) => ({ name, text: sampleCopy(text, locale()) }));
  const response = await fetch(`${from}?look=new`, { credentials: "omit" });
  if (!response.ok) throw new Error(`${from} answered with ${response.status}`);
  const text = await response.text();
  // The rhinoceros is weighed on the home page too. It is the same there in every language.
  return [{ name: from.slice(from.lastIndexOf("/") + 1), text: from === RHINOCEROS ? text : sampleCopy(text, locale()) }];
}
