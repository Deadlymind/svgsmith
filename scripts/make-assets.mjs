// Generates the bundled sample SVGs and the Open Graph image.
// Run with: node scripts/make-assets.mjs
// Uses sharp, which is installed alongside Next.js. All artwork is drawn here, so the samples
// are free to redistribute. The samples are written the way design tools export files (editor
// metadata, comments, long decimals, redundant groups) so there is something to optimise.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const samples = path.join(root, "public", "samples");
await mkdir(samples, { recursive: true });

/** Small seeded generator so every run produces the same files. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const editorHead = () => `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with a vector editor (sample file for SVGSmith) -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">`;

const metadata = (title) => `  <metadata id="metadata8">
    <rdf:RDF>
      <cc:Work rdf:about="">
        <dc:format>image/svg+xml</dc:format>
        <dc:type rdf:resource="http://purl.org/dc/dcmitype/StillImage"/>
        <dc:title>${title}</dc:title>
      </cc:Work>
    </rdf:RDF>
  </metadata>`;

const namespaces = `xmlns="http://www.w3.org/2000/svg"
   xmlns:xlink="http://www.w3.org/1999/xlink"
   xmlns:dc="http://purl.org/dc/elements/1.1/"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"`;

// 1. Anvil badge: a logo with gradients, groups and transforms ------------------------------
{
  const rand = rng(11);
  let sparks = "";
  for (let i = 0; i < 14; i++) {
    const angle = -Math.PI * (0.15 + rand() * 0.7);
    const r0 = 34 + rand() * 18;
    const r1 = r0 + 10 + rand() * 26;
    const cx = 256.000001;
    const cy = 250.499999;
    sparks += `      <path
         id="spark${i}"
         inkscape:connector-curvature="0"
         style="fill:none;stroke:#ffb347;stroke-width:${(2.2 + rand() * 3).toFixed(5)};stroke-linecap:round;stroke-opacity:${(0.55 + rand() * 0.45).toFixed(6)}"
         d="M ${(cx + Math.cos(angle) * r0).toFixed(6)},${(cy + Math.sin(angle) * r0).toFixed(6)} L ${(cx + Math.cos(angle) * r1).toFixed(6)},${(cy + Math.sin(angle) * r1).toFixed(6)}" />\n`;
  }
  const svg = `${editorHead()}
<svg
   ${namespaces}
   version="1.1"
   id="svg2"
   width="512px"
   height="512px"
   viewBox="0 0 512 512"
   enable-background="new 0 0 512 512"
   xml:space="preserve"
   sodipodi:docname="anvil-badge.svg"
   inkscape:version="1.2">
  <title id="title4">Anvil badge</title>
  <desc id="desc6">Created with a vector editor</desc>
${metadata("Anvil badge")}
  <sodipodi:namedview
     pagecolor="#ffffff"
     bordercolor="#666666"
     borderopacity="1"
     inkscape:zoom="1.4142136"
     inkscape:cx="256.00000"
     inkscape:cy="256.00000"
     id="namedview10" />
  <defs id="defs12">
    <linearGradient id="linearGradientSteel" x1="0.000000" y1="0.000000" x2="0.000000" y2="1.000000">
      <stop id="stop14" offset="0.000000" style="stop-color:#5b6b7a;stop-opacity:1.000000" />
      <stop id="stop16" offset="1.000000" style="stop-color:#27323d;stop-opacity:1.000000" />
    </linearGradient>
    <linearGradient id="linearGradientUnused" x1="0" y1="0" x2="1" y2="0">
      <stop id="stop18" offset="0" style="stop-color:#ff0000" />
      <stop id="stop20" offset="1" style="stop-color:#0000ff" />
    </linearGradient>
    <radialGradient id="radialGradientGlow" cx="0.500000" cy="0.500000" r="0.500000">
      <stop id="stop22" offset="0.000000" style="stop-color:#ffd27a;stop-opacity:0.950000" />
      <stop id="stop24" offset="1.000000" style="stop-color:#ff7a18;stop-opacity:0.000000" />
    </radialGradient>
  </defs>
  <!-- Background disc -->
  <g id="layer1" inkscape:label="Background" inkscape:groupmode="layer" transform="translate(0.000000,0.000000)">
    <g id="g26">
      <circle id="circle28" cx="256.000000" cy="256.000000" r="240.000000" style="fill:#12202b;fill-opacity:1;stroke:#1fb5a8;stroke-width:12.000000;stroke-miterlimit:4;stroke-dasharray:none" />
      <circle id="circle30" cx="256.000000" cy="256.000000" r="214.000000" style="fill:none;stroke:#1fb5a8;stroke-width:2.500000;stroke-opacity:0.450000;stroke-dasharray:4.000000,9.000000" />
    </g>
  </g>
  <!-- Anvil -->
  <g id="layer2" inkscape:label="Anvil" inkscape:groupmode="layer">
    <g id="g32" transform="translate(16.000000,34.000000)">
      <g id="g34" transform="scale(1.000000)">
        <ellipse id="ellipse36" cx="240.000000" cy="216.500000" rx="96.000000" ry="96.000000" style="fill:url(#radialGradientGlow)" />
        <path
           id="path38"
           inkscape:connector-curvature="0"
           sodipodi:nodetypes="cccccccccccccc"
           style="fill:url(#linearGradientSteel);fill-rule:nonzero;stroke:#0b141b;stroke-width:6.000000;stroke-linejoin:round"
           d="M 96.000000,224.000000 L 300.000000,224.000000 C 336.000000,224.000000 364.000000,232.000000 392.000000,252.000000 C 364.000000,272.000000 336.000000,280.000000 300.000000,280.000000 L 272.000000,280.000000 C 266.000000,312.000000 276.000000,338.000000 300.000000,356.000000 L 300.000000,364.000000 L 160.000000,364.000000 L 160.000000,356.000000 C 184.000000,338.000000 194.000000,312.000000 188.000000,280.000000 L 152.000000,280.000000 C 120.000000,280.000000 102.000000,258.000000 96.000000,224.000000 Z" />
        <rect id="rect40" x="140.000000" y="364.000000" width="180.000000" height="34.000000" rx="6.000000" ry="6.000000" style="fill:#27323d;stroke:#0b141b;stroke-width:6.000000;stroke-linejoin:round" />
        <polygon id="polygon42" points="110.000000,224.000000 290.000000,224.000000 290.000000,236.000000 118.000000,236.000000" style="fill:#8fa3b5;fill-opacity:0.550000" />
      </g>
    </g>
    <!-- The path being forged, with its control handles -->
    <g id="g44">
      <path id="path46" inkscape:connector-curvature="0" style="fill:none;stroke:#ff8a1f;stroke-width:9.000000;stroke-linecap:round" d="M 150.000000,246.000000 C 196.000000,170.000000 300.000000,300.000000 352.000000,222.000000" />
      <line id="line48" x1="150.000000" y1="246.000000" x2="196.000000" y2="170.000000" style="stroke:#e8f4f3;stroke-width:2.000000" />
      <line id="line50" x1="352.000000" y1="222.000000" x2="300.000000" y2="300.000000" style="stroke:#e8f4f3;stroke-width:2.000000" />
      <rect id="rect52" x="142.000000" y="238.000000" width="16.000000" height="16.000000" style="fill:#e8f4f3;stroke:#12202b;stroke-width:2.000000" />
      <rect id="rect54" x="344.000000" y="214.000000" width="16.000000" height="16.000000" style="fill:#e8f4f3;stroke:#12202b;stroke-width:2.000000" />
      <ellipse id="ellipse56" cx="196.000000" cy="170.000000" rx="7.000000" ry="7.000000" style="fill:#1fb5a8;stroke:#e8f4f3;stroke-width:2.000000" />
      <ellipse id="ellipse58" cx="300.000000" cy="300.000000" rx="7.000000" ry="7.000000" style="fill:#1fb5a8;stroke:#e8f4f3;stroke-width:2.000000" />
    </g>
    <g id="g60" inkscape:label="Sparks">
${sparks}    </g>
    <g id="g62" display="none">
      <rect id="rect64" x="0" y="0" width="512" height="512" style="fill:#ff00ff" />
    </g>
  </g>
</svg>
`;
  await writeFile(path.join(samples, "anvil-badge.svg"), svg);
  console.log("wrote public/samples/anvil-badge.svg");
}

// 2. Forge at night: an illustration with many generated shapes ----------------------------
{
  const rand = rng(29);
  const W = 960;
  const H = 600;
  let stars = "";
  for (let i = 0; i < 90; i++) {
    stars += `      <circle id="star${i}" cx="${(rand() * W).toFixed(6)}" cy="${(rand() * 330).toFixed(6)}" r="${(0.6 + rand() * 1.7).toFixed(6)}" style="fill:#f4f1de;fill-opacity:${(0.25 + rand() * 0.7).toFixed(6)}" />\n`;
  }
  const ridge = (base, amp, step, seed) => {
    const r = rng(seed);
    let d = `M 0.000000,${H.toFixed(6)} L 0.000000,${base.toFixed(6)}`;
    for (let x = step; x <= W; x += step) d += ` L ${x.toFixed(6)},${(base - r() * amp).toFixed(6)}`;
    return `${d} L ${W.toFixed(6)},${H.toFixed(6)} Z`;
  };
  let trees = "";
  for (let i = 0; i < 26; i++) {
    const x = 20 + rand() * (W - 40);
    if (x > 360 && x < 640) continue;
    const h = 46 + rand() * 60;
    const y = 470 + rand() * 40;
    trees += `      <polygon id="tree${i}" points="${x.toFixed(5)},${(y - h).toFixed(5)} ${(x + h * 0.26).toFixed(5)},${y.toFixed(5)} ${(x - h * 0.26).toFixed(5)},${y.toFixed(5)}" style="fill:#0d2b2a;fill-opacity:1" />\n`;
  }
  let smoke = "";
  for (let i = 0; i < 9; i++) {
    smoke += `      <circle id="smoke${i}" cx="${(566 + i * 9 + rand() * 12).toFixed(6)}" cy="${(318 - i * 26 - rand() * 8).toFixed(6)}" r="${(9 + i * 3.4 + rand() * 4).toFixed(6)}" style="fill:#c9d6df;fill-opacity:${(0.34 - i * 0.03).toFixed(6)}" />\n`;
  }
  let embers = "";
  for (let i = 0; i < 22; i++) {
    embers += `      <rect id="ember${i}" x="${(430 + rand() * 110).toFixed(6)}" y="${(360 + rand() * 90).toFixed(6)}" width="${(1.5 + rand() * 2.5).toFixed(6)}" height="${(1.5 + rand() * 2.5).toFixed(6)}" transform="rotate(${(rand() * 90).toFixed(4)})" style="fill:#ffb347;fill-opacity:${(0.4 + rand() * 0.6).toFixed(6)}" />\n`;
  }
  const svg = `${editorHead()}
<svg
   ${namespaces}
   version="1.1"
   id="svg2"
   width="${W}"
   height="${H}"
   viewBox="0 0 ${W} ${H}"
   sodipodi:docname="forge-at-night.svg">
  <title id="title4">Forge at night</title>
${metadata("Forge at night")}
  <defs id="defs6">
    <linearGradient id="skyGradient" gradientUnits="objectBoundingBox" x1="0.000000" y1="0.000000" x2="0.000000" y2="1.000000">
      <stop id="stop8" offset="0.000000" stop-color="rgb(9, 20, 33)" />
      <stop id="stop10" offset="0.600000" stop-color="rgb(18, 52, 66)" />
      <stop id="stop12" offset="1.000000" stop-color="rgb(31, 110, 104)" />
    </linearGradient>
    <radialGradient id="fireGlow" cx="0.500000" cy="0.500000" r="0.500000">
      <stop id="stop14" offset="0.000000" stop-color="#ffd27a" stop-opacity="0.900000" />
      <stop id="stop16" offset="0.400000" stop-color="#ff8a1f" stop-opacity="0.450000" />
      <stop id="stop18" offset="1.000000" stop-color="#ff8a1f" stop-opacity="0.000000" />
    </radialGradient>
    <clipPath id="unusedClip"><rect x="0" y="0" width="10" height="10" /></clipPath>
  </defs>
  <g id="layerSky" inkscape:groupmode="layer" inkscape:label="Sky">
    <rect id="rectSky" x="0.000000" y="0.000000" width="${W}.000000" height="${H}.000000" fill="url(#skyGradient)" />
    <circle id="moon" cx="770.000000" cy="120.000000" r="46.000000" style="fill:#f4f1de;fill-opacity:1.000000" />
    <circle id="moonShade" cx="788.000000" cy="108.000000" r="40.000000" style="fill:#0f2b3a;fill-opacity:1.000000" />
    <g id="stars">
${stars}    </g>
  </g>
  <g id="layerLand" inkscape:groupmode="layer" inkscape:label="Land">
    <path id="ridgeFar" inkscape:connector-curvature="0" style="fill:#16414a;fill-opacity:1.000000;stroke:none" d="${ridge(390, 90, 40, 3)}" />
    <path id="ridgeNear" inkscape:connector-curvature="0" style="fill:#0f3238;fill-opacity:1.000000;stroke:none" d="${ridge(450, 60, 30, 5)}" />
    <g id="trees">
${trees}    </g>
    <rect id="ground" x="0.000000" y="500.000000" width="${W}.000000" height="100.000000" style="fill:#0a2224;fill-opacity:1.000000" />
  </g>
  <g id="layerForge" inkscape:groupmode="layer" inkscape:label="Forge">
    <ellipse id="glow" cx="486.000000" cy="440.000000" rx="190.000000" ry="150.000000" style="fill:url(#fireGlow)" />
    <g id="smoke">
${smoke}    </g>
    <g id="hut" transform="translate(380.000000,330.000000)">
      <rect id="chimney" x="170.000000" y="-14.000000" width="26.000000" height="60.000000" style="fill:#1c2b33;stroke:#0b141b;stroke-width:3.000000" />
      <polygon id="roof" points="-18.000000,60.000000 110.000000,-6.000000 238.000000,60.000000" style="fill:#24404a;stroke:#0b141b;stroke-width:3.000000;stroke-linejoin:round" />
      <rect id="wall" x="0.000000" y="60.000000" width="220.000000" height="112.000000" style="fill:#1c2b33;stroke:#0b141b;stroke-width:3.000000" />
      <rect id="door" x="30.000000" y="92.000000" width="58.000000" height="80.000000" rx="29.000000" ry="29.000000" style="fill:#ff8a1f;stroke:#0b141b;stroke-width:3.000000" />
      <rect id="doorCore" x="42.000000" y="112.000000" width="34.000000" height="60.000000" rx="17.000000" ry="17.000000" style="fill:#ffd27a;fill-opacity:0.900000" />
      <rect id="window" x="130.000000" y="96.000000" width="54.000000" height="40.000000" style="fill:#ffb347;stroke:#0b141b;stroke-width:3.000000" />
      <line id="windowBarV" x1="157.000000" y1="96.000000" x2="157.000000" y2="136.000000" style="stroke:#0b141b;stroke-width:3.000000" />
      <line id="windowBarH" x1="130.000000" y1="116.000000" x2="184.000000" y2="116.000000" style="stroke:#0b141b;stroke-width:3.000000" />
    </g>
    <g id="embers">
${embers}    </g>
  </g>
</svg>
`;
  await writeFile(path.join(samples, "forge-at-night.svg"), svg);
  console.log("wrote public/samples/forge-at-night.svg");
}

// 3. Pen tool icon: a small stroke icon styled with a class --------------------------------
{
  const svg = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generator: sample icon for SVGSmith -->
<svg version="1.1" id="Layer_1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" x="0px" y="0px"
	 width="24px" height="24px" viewBox="0 0 24 24" enable-background="new 0 0 24 24" xml:space="preserve">
<style type="text/css">
	.st0{fill:none;stroke:#0F766E;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;stroke-miterlimit:10;}
	.st1{fill:#F97316;stroke:#0F766E;stroke-width:1.5;stroke-linejoin:round;}
	.st2{fill:none;stroke:#0F766E;stroke-width:1.5;stroke-linecap:round;stroke-dasharray:0.5000,2.5000;}
</style>
<title>Pen tool</title>
<g id="pen_tool">
	<g>
		<path class="st0" d="M11.9999995,3.0000000 L16.5000000,10.2500000 C17.2500000,13.7500000 16.2500000,16.5000000 14.5000000,18.0000000 L9.5000000,18.0000000 C7.7500000,16.5000000 6.7500000,13.7500000 7.5000000,10.2500000 L11.9999995,3.0000000 z"/>
		<line class="st0" x1="12.0000000" y1="3.0000000" x2="12.0000000" y2="11.2500000"/>
		<circle class="st1" cx="12.0000000" cy="12.7500000" r="1.5000000"/>
	</g>
	<g>
		<rect x="8.5000000" y="18.0000000" class="st0" width="7.0000000" height="3.0000000"/>
		<path class="st2" d="M3.0000000,21.0000000 C5.5000000,20.2500000 6.5000000,19.5000000 8.5000000,19.5000000"/>
		<path class="st2" d="M21.0000000,21.0000000 C18.5000000,20.2500000 17.5000000,19.5000000 15.5000000,19.5000000"/>
	</g>
</g>
</svg>
`;
  await writeFile(path.join(samples, "pen-tool-icon.svg"), svg);
  console.log("wrote public/samples/pen-tool-icon.svg");
}

// 4. Open Graph image ------------------------------------------------------------------------
{
  const mark = `<g transform="translate(96 92) scale(3.5)">
    <rect width="32" height="32" rx="7" fill="#14b8a6"/>
    <path d="M5.5 12.5h13.8c2.9 0 5.2.7 7.2 2.2-2 1.6-4.3 2.3-7.2 2.3h-1.5c-.4 2.4.3 4.2 2.2 5.5v.5H10v-.5c1.900-1.300 2.600-3.100 2.200-5.500h-2.400c-2.300 0-3.800-1.700-4.300-4.500z" fill="#fff"/>
    <rect x="8.500" y="23.500" width="13" height="2.800" rx=".8" fill="#fff"/>
    <path d="M8 7h16" stroke="#fff" stroke-width="1.300" stroke-linecap="round"/>
    <rect x="13.800" y="4.800" width="4.400" height="4.400" fill="#fff"/>
    <circle cx="8" cy="7" r="1.700" fill="#fb923c"/><circle cx="24" cy="7" r="1.700" fill="#fb923c"/>
  </g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1a1f"/><stop offset="1" stop-color="#0f2f33"/></linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#5eead4" stroke-opacity=".07"/></pattern>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#grid)"/>
  ${mark}
  <text x="232" y="170" font-family="Segoe UI, Arial, sans-serif" font-size="64" font-weight="700" fill="#f0fdfa">SVG<tspan fill="#2dd4bf">Smith</tspan></text>
  <text x="96" y="312" font-family="Segoe UI, Arial, sans-serif" font-size="68" font-weight="700" fill="#f0fdfa">Optimise, inspect and</text>
  <text x="96" y="392" font-family="Segoe UI, Arial, sans-serif" font-size="68" font-weight="700" fill="#f0fdfa">convert SVG in your browser</text>
  <text x="96" y="462" font-family="Segoe UI, Arial, sans-serif" font-size="30" fill="#99f6e4" fill-opacity=".85">SVGO optimiser · before and after diff · PNG, React, CSS and data URI export</text>
  <g font-family="Consolas, Menlo, monospace" font-size="26">
    <rect x="96" y="512" width="214" height="56" rx="12" fill="#f0fdfa" fill-opacity=".08" stroke="#5eead4" stroke-opacity=".3"/>
    <text x="120" y="549" fill="#f0fdfa" fill-opacity=".8">12.4 KB</text>
    <path d="M334 540h44m-12-10 12 10-12 10" fill="none" stroke="#fb923c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="402" y="512" width="200" height="56" rx="12" fill="#14b8a6"/>
    <text x="426" y="549" fill="#042f2e" font-weight="700">3.1 KB</text>
    <text x="630" y="549" fill="#5eead4">−75%   free, private, no upload</text>
  </g>
</svg>`;
  const out = path.join(root, "public", "og.png");
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
  console.log("wrote public/og.png");
}
