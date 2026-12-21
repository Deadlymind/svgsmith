export type Sample = { name: string; label: string; hint: string; path?: string; markup?: string };

/**
 * A deliberately hostile file, kept as a string rather than a file under /samples so that it is
 * never served as a document of its own. It carries a script, two event handlers, a remote
 * image, an external <use> target and a CSS import. None of it runs or loads inside SVGSmith,
 * and the "Strip scripts and external references" clean-up removes all of it from the output.
 */
const UNSAFE_MARKUP = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="240" height="160" viewBox="0 0 240 160" onload="window.__svgsmithProbe = 'onload ran'">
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

export const SAMPLES: Sample[] = [
  { name: "anvil-badge.svg", label: "Anvil badge", hint: "Logo exported from an editor: metadata, IDs, long decimals", path: "/samples/anvil-badge.svg" },
  { name: "forge-at-night.svg", label: "Forge at night", hint: "Illustration with gradients and a few hundred shapes", path: "/samples/forge-at-night.svg" },
  { name: "pen-tool-icon.svg", label: "Pen tool icon", hint: "24 px stroke icon styled with CSS classes", path: "/samples/pen-tool-icon.svg" },
  { name: "untrusted-example.svg", label: "Untrusted example", hint: "Carries a script, event handlers and remote references", markup: UNSAFE_MARKUP },
];

type BundledSample = { name: string; text: string; bundled: true };

export async function loadSample(sample: Sample): Promise<BundledSample> {
  if (sample.markup !== undefined) return { bundled: true, name: sample.name, text: sample.markup };
  const response = await fetch(sample.path!);
  if (!response.ok) throw new Error(`Could not load ${sample.name}`);
  return { bundled: true, name: sample.name, text: await response.text() };
}

export async function loadSamples(): Promise<BundledSample[]> {
  return Promise.all(SAMPLES.map(loadSample));
}
