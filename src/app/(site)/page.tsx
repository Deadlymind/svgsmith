import Link from "next/link";
import {
  ArrowRight,
  Braces,
  Code2,
  Crop,
  Diff,
  FileArchive,
  FileCode2,
  Gauge,
  ImageDown,
  Layers,
  Lock,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  SplitSquareHorizontal,
  WandSparkles,
  ZoomIn,
} from "lucide-react";
import { HeroDropzone } from "@/components/landing/hero-dropzone";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { siteConfig } from "@/lib/site";
import { highlightXml } from "@/lib/svg/highlight";

const features = [
  { icon: WandSparkles, title: "SVGO, with every switch", text: "Forty-odd plugins, grouped into safe clean-up and aggressive rewrites, each with a plain explanation of what it does." },
  { icon: Gauge, title: "Raw and gzipped sizes", text: "See the original size, the new size and the saving, both as stored and as your server will actually send it." },
  { icon: SplitSquareHorizontal, title: "Before and after", text: "Wipe between the two with a slider or put them side by side, on light, dark or checkerboard, with zoom and pan." },
  { icon: Diff, title: "Pixel-difference check", text: "Both versions are rendered and compared. If the picture changed you are warned, and the changed pixels are marked." },
  { icon: Code2, title: "Live code editor", text: "Syntax-coloured source that re-renders as you type, with the line and reason when the markup is not valid." },
  { icon: ImageDown, title: "PNG, JPEG and WebP", text: "Export at 1× to 8× or any pixel size, on a transparent or coloured background. Favicon sets in one ZIP." },
  { icon: Braces, title: "React components", text: "JSX or TSX with camel-cased attributes, optional props, currentColor and 1em sizing, ready to paste." },
  { icon: FileCode2, title: "CSS and data URIs", text: "A background-image rule, an <img> tag or a bare data URI, URL-encoded for size or base64 for safety." },
  { icon: Palette, title: "Colour replacement", text: "Every colour in the file, listed with how often it is used. Swap any of them, or switch the lot to currentColor." },
  { icon: Crop, title: "viewBox tools", text: "Crop the viewBox to the artwork, add padding, flip, rotate, and change every stroke width at once." },
  { icon: Layers, title: "Batch and ZIP", text: "Optimise a whole folder with one set of options and download a ZIP with a CSV summary of the savings." },
  { icon: ZoomIn, title: "Keyboard friendly", text: "Pan with the arrow keys, zoom with plus and minus, move the comparison slider, and reach every control by tabbing." },
];

const stripped = ["<script> elements", "onload, onclick and other handlers", "javascript: links", "Remote images and fonts", "External <use> targets", "CSS @import and remote url()", "iframe, object and embed", "DOCTYPE entities"];

const steps = [
  { title: "Add SVGs", text: "Drop files, pick them, or paste markup straight from your editor or a web page." },
  { title: "Tune and check", text: "Pick a preset or flip individual plugins. The size, the preview and the pixel check update as you go." },
  { title: "Take it away", text: "Download the SVG, or export PNG, a React component, CSS or a data URI. Batches leave as a ZIP." },
];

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

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  applicationCategory: "DesignApplication",
  operatingSystem: "Any (web browser)",
  description: siteConfig.description,
  url: siteConfig.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: features.map((f) => f.title),
};

const brandButton = "h-11 bg-brand px-5 text-base text-brand-foreground hover:bg-brand/90";

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_left,black_10%,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pt-14 pb-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:pt-20 lg:pb-20">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-md border bg-background/80 px-2.5 py-1 font-mono text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-ember" aria-hidden="true" /> free · no sign-up · runs in your browser
            </div>
            <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl lg:text-[3.5rem]">
              Hammer your SVGs <span className="text-brand">into shape.</span>
            </h1>
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              SVGSmith optimises SVG files with SVGO, shows you exactly what changed, and converts the result to PNG, React, CSS
              or a data URI. Your files never leave your device, and scripts inside them never run.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className={brandButton}>
                <Link href="/optimize/">
                  Open the optimiser <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
                <Link href="/optimize/?sample=1">Try the samples</Link>
              </Button>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Lock className="size-4" /> No uploads
              </li>
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="size-4" /> Safe with untrusted files
              </li>
              <li className="flex items-center gap-1.5">
                <FileArchive className="size-4" /> Batch to ZIP
              </li>
            </ul>
          </div>
          <HeroDropzone />
        </div>
      </section>

      {/* Before and after */}
      <section className="border-b bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Same picture, a fraction of the markup</h2>
            <p className="mt-3 text-muted-foreground">
              Design tools export SVG padded with metadata, editor attributes, IDs nobody references and numbers with six decimals.
              None of it is drawn. SVGSmith takes it out and proves the pixels did not move.
            </p>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <figure className="min-w-0 overflow-hidden rounded-xl border bg-card">
              <figcaption className="flex items-center justify-between border-b px-4 py-2 font-mono text-xs">
                <span className="text-muted-foreground">check.svg · exported</span>
                <span className="tabular">{BEFORE.length} B</span>
              </figcaption>
              <pre className="code-layer overflow-x-auto p-4" dangerouslySetInnerHTML={{ __html: highlightXml(BEFORE) }} />
            </figure>
            <figure className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-brand/40 bg-card">
              <figcaption className="flex items-center justify-between border-b px-4 py-2 font-mono text-xs">
                <span className="text-muted-foreground">check.svg · optimised</span>
                <span className="tabular font-semibold text-brand">
                  {AFTER.length} B · −{Math.round((1 - AFTER.length / BEFORE.length) * 100)}%
                </span>
              </figcaption>
              <pre className="code-layer p-4 break-all !whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: highlightXml(AFTER) }} />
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
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <p className="font-mono text-sm text-brand">features</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">Everything between the export and the commit</h2>
            <p className="mt-3 text-muted-foreground">Optimise, inspect, fix and convert, without installing a CLI or sending artwork to someone else&apos;s server.</p>
          </div>
          <div className="grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => (
              <div key={f.title} className="border-t pt-4">
                <div className="flex items-center justify-between">
                  <f.icon className="size-5 text-brand" aria-hidden="true" />
                  <span className="tabular font-mono text-xs text-muted-foreground/70">{String(i + 1).padStart(2, "0")}</span>
                </div>
                <h3 className="mt-3 text-[17px] font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Safety */}
      <section className="border-y bg-muted/30">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="font-mono text-sm text-brand">safety</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">An SVG is a program. Treat it like one.</h2>
            <p className="mt-4 text-muted-foreground">
              An SVG file can carry JavaScript, event handlers and links that phone home. SVGSmith only ever displays a file through
              an image element, where browsers refuse to run scripts or fetch anything, and it reads the markup with an inert parser.
              So opening a stranger&apos;s file here is safe.
            </p>
            <p className="mt-3 text-muted-foreground">
              The file you download is cleaned too. “Strip scripts and external references” is on by default and tells you what it removed.
            </p>
            <Button asChild variant="link" className="mt-2 px-0">
              <Link href="/privacy/">
                Read the privacy policy <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="rounded-xl border bg-card p-5">
            <div className="flex items-center gap-2 text-sm font-medium">
              <ShieldCheck className="size-4 text-brand" aria-hidden="true" /> Removed from the output by default
            </div>
            <ul className="mt-4 grid gap-x-6 gap-y-2.5 font-mono text-[13px] sm:grid-cols-2">
              {stripped.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-[7px] h-px w-3 shrink-0 bg-ember" aria-hidden="true" />
                  <span className="text-muted-foreground line-through decoration-ember/60">{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">Kept: embedded bitmaps, references to IDs inside the file, and ordinary web links.</p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section>
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-bold tracking-tight">Three strikes and it is done</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand font-heading text-lg font-bold text-brand-foreground">{i + 1}</span>
                <div>
                  <h3 className="text-lg font-semibold">{s.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border bg-card px-5 py-4 text-sm">
            <span className="flex items-center gap-2 font-medium">
              <SlidersHorizontal className="size-4 text-brand" aria-hidden="true" /> Exports
            </span>
            {["SVG", "PNG", "JPEG", "WebP", "Favicon set", "JSX", "TSX", "CSS background", "<img> tag", "Data URI", "ZIP"].map((x) => (
              <span key={x} className="font-mono text-[13px] text-muted-foreground">
                {x}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ teaser */}
      <section className="border-t bg-muted/30">
        <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-bold tracking-tight">Common questions</h2>
          <dl className="mt-8 divide-y rounded-xl border bg-background">
            {faqs.slice(1, 6).map((f) => (
              <div key={f.q} className="p-5">
                <dt className="font-medium">{f.q}</dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8">
            <Button asChild variant="outline">
              <Link href="/faq/">
                See all questions <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-5 px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-bold tracking-tight text-balance">Got an SVG that could lose some weight?</h2>
          <p className="max-w-lg text-muted-foreground">Drop it in, or explore with the samples. It takes seconds and costs nothing.</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className={brandButton}>
              <Link href="/optimize/">
                Open the optimiser <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
              <Link href="/optimize/?sample=1">Try the samples</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
