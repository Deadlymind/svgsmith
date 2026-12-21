"use client";

import { useLocale } from "@/use-locale";
import { highlightXml } from "@/lib/svg/highlight";
import { sampleCopy } from "@/lib/svg/sample-copy";

const BEFORE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Created with a vector editor -->
<svg xmlns="http://www.w3.org/2000/svg"
     xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
     width="24px" height="24px" viewBox="0 0 24 24">
  <metadata id="metadata8">…</metadata>
  <g id="layer1" inkscape:label="Layer 1">
    <circle id="circle12" cx="12.000000" cy="12.000000"
            r="9.000000" style="fill:#0d9488;fill-opacity:1"/>
    <path id="path14" style="fill:none;stroke:#ffffff;
          stroke-width:2.000000;stroke-linecap:round"
          d="M 7.500000,12.250000 L 10.750000,15.500000
             L 16.500000,9.000000"/>
  </g>
</svg>`;

const AFTER = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#0d9488"/><path fill="none" stroke="#fff" stroke-linecap="round" stroke-width="2" d="M7.5 12.25l3.25 3.25L16.5 9"/></svg>`;

export function MarkupExample() {
  const lang = useLocale();
  const before = sampleCopy(BEFORE, lang);
  const bytes = new TextEncoder().encode(before).byteLength;
  return (
    <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
      <figure className="min-w-0 overflow-hidden rounded-xl border bg-card">
        <figcaption className="flex items-center justify-between border-b px-4 py-2 font-mono text-xs">
          <span className="text-muted-foreground">check.svg · exported</span>
          <span dir="ltr" className="tabular">{bytes} B</span>
        </figcaption>
        <pre dir="ltr" className="code-layer overflow-x-auto p-4" dangerouslySetInnerHTML={{ __html: highlightXml(before) }} />
      </figure>
      <figure className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-brand/40 bg-card">
        <figcaption className="flex items-center justify-between border-b px-4 py-2 font-mono text-xs">
          <span className="text-muted-foreground">check.svg · optimised</span>
          <span dir="ltr" className="tabular font-semibold text-brand">
            {AFTER.length} B · −{Math.round((1 - AFTER.length / bytes) * 100)}%
          </span>
        </figcaption>
        <pre dir="ltr" className="code-layer p-4 break-all !whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: highlightXml(AFTER) }} />
        <div className="mt-auto flex items-center gap-4 border-t px-4 py-3">
          <svg viewBox="0 0 24 24" className="size-12 shrink-0" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="#0d9488" />
            <path fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="2" d="M7.5 12.25l3.25 3.25L16.5 9" />
          </svg>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Pixel check: identical.</span> Both versions are rendered and compared before you download anything.
          </p>
        </div>
      </figure>
    </div>
  );
}
