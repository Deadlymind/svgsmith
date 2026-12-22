"use client";

import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Notice, Problem } from "./messages";

import { useId, useMemo, useState } from "react";
import { Copy, Download, FileArchive, Link2, Link2Off, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { formatBytes } from "@/lib/format";
import { componentName, cssBackground, dataUri, type DataUriEncoding, imgTag, toReactComponent } from "@/lib/svg/convert";
import { baseName, buildZip, copyText, downloadBlob, downloadText } from "@/lib/svg/download";
import { canvasToBlob, MAX_CANVAS_SIDE, rasterize, svgDataUri } from "@/lib/svg/raster";
import { cn } from "@/lib/utils";
import { CodeBlock } from "./code-editor";

type Kind = "image" | "favicon" | "react" | "uri";

const KINDS: { id: Kind; label: string }[] = [
  { id: "image", label: "Image" },
  { id: "favicon", label: "Favicons" },
  { id: "react", label: "React" },
  { id: "uri", label: "Data URI" },
];

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="flex rounded-lg border bg-muted/50 p-0.5" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "flex-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring",
            value === option.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function CheckRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-[13px] leading-snug font-medium">
          {label}
        </Label>
        {hint && <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} className="mt-0.5 data-checked:bg-brand" />
    </div>
  );
}

function BackgroundField({ transparent, color, onTransparent, onColor, forceColor }: { transparent: boolean; color: string; onTransparent: (value: boolean) => void; onColor: (value: string) => void; forceColor?: boolean }) {
  const id = useId();
  return (
    <div>
      <span className="mb-1.5 block text-[13px] font-medium">Background</span>
      <div className="flex items-center gap-2">
        <Segmented
          label="Background"
          value={transparent && !forceColor ? "transparent" : "color"}
          options={[
            { id: "transparent", label: "Transparent" },
            { id: "color", label: "Colour" },
          ]}
          onChange={(value) => onTransparent(value === "transparent")}
        />
        <label htmlFor={id} className={cn("flex items-center gap-2 text-xs", transparent && !forceColor && "opacity-40")}>
          <input id={id} type="color" value={color} onChange={(event) => onColor(event.target.value)} disabled={transparent && !forceColor} className="size-7 cursor-pointer rounded-md border bg-transparent p-0.5" />
          <span translate="no" dir="ltr" className="tabular font-mono">{color}</span>
          <span className="sr-only">Background colour</span>
        </label>
      </div>
      {forceColor && transparent && <p className="mt-1.5 text-xs text-muted-foreground">JPEG has no transparency, so the colour is used.</p>}
    </div>
  );
}

function CopyDownload({ text, filename, type, what }: { text: string; filename?: string; type?: string; what: string }) {
  return (
    <div className="flex gap-1.5">
      <Button
        variant="outline"
        size="sm"
        onClick={async () => {
          if (await copyText(text)) toast.success(`${what} copied`);
          else toast.error("Your browser blocked the clipboard. Select the text and copy it by hand.");
        }}
      >
        <Copy /> Copy
      </Button>
      {filename && (
        <Button variant="outline" size="sm" onClick={() => downloadText(text, filename, type)}>
          <Download /> {filename.slice(filename.lastIndexOf("."))}
        </Button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

type ImageFormat = "png" | "jpeg" | "webp";
const FORMATS: { id: ImageFormat; label: string }[] = [
  { id: "png", label: "PNG" },
  { id: "jpeg", label: "JPEG" },
  { id: "webp", label: "WebP" },
];
const SCALES = [1, 2, 3, 4, 6, 8];

function ImageExport({ svg, name, width, height }: { svg: string; name: string; width: number; height: number }) {
  const lang = useLocale();
  const [format, setFormat] = useState<ImageFormat>("png");
  const [scale, setScale] = useState<number | null>(1);
  const [custom, setCustom] = useState({ width: String(Math.round(width)), height: String(Math.round(height)) });
  const [locked, setLocked] = useState(true);
  const [transparent, setTransparent] = useState(true);
  const [color, setColor] = useState("#ffffff");
  const [quality, setQuality] = useState(92);
  const [working, setWorking] = useState(false);
  const [last, setLast] = useState<{ filename: string; details: string } | null>(null);
  const widthId = useId();
  const heightId = useId();

  const outWidth = scale !== null ? Math.max(1, Math.round(width * scale)) : Math.round(Number(custom.width));
  const outHeight = scale !== null ? Math.max(1, Math.round(height * scale)) : Math.round(Number(custom.height));
  const valid = Number.isFinite(outWidth) && Number.isFinite(outHeight) && outWidth >= 1 && outHeight >= 1;
  const tooLarge = valid && (outWidth > MAX_CANVAS_SIDE || outHeight > MAX_CANVAS_SIDE);

  const setCustomSide = (side: "width" | "height", value: string) => {
    setScale(null);
    setCustom((previous) => {
      const next = { ...previous, [side]: value };
      const n = Number(value);
      if (locked && Number.isFinite(n) && n > 0) {
        if (side === "width") next.height = String(Math.max(1, Math.round((n * height) / width)));
        else next.width = String(Math.max(1, Math.round((n * width) / height)));
      }
      return next;
    });
  };

  const save = async () => {
    setWorking(true);
    try {
      const canvas = await rasterize(svg, { width: outWidth, height: outHeight, background: format === "jpeg" || !transparent ? color : null });
      const blob = await canvasToBlob(canvas, `image/${format}`, format === "png" ? undefined : quality / 100);
      const suffix = scale !== null && scale !== 1 ? `@${scale}x` : scale === null ? `-${outWidth}x${outHeight}` : "";
      const filename = `${baseName(name)}${suffix}.${format === "jpeg" ? "jpg" : format}`;
      downloadBlob(blob, filename);
      setLast({ filename, details: `${outWidth} × ${outHeight} px · ${formatBytes(blob.size)}` });
    } catch (error) {
      toast.error(<Problem error={error} fallback="The image could not be exported." />);
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <span className="mb-1.5 block text-[13px] font-medium">Format</span>
        <Segmented label="Image format" value={format} options={FORMATS} onChange={setFormat} />
      </div>
      <div>
        <span className="mb-1.5 block text-[13px] font-medium">Scale</span>
        <div className="grid grid-cols-6 gap-1" role="radiogroup" aria-label="Scale">
          {SCALES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={scale === s}
              onClick={() => {
                setScale(s);
                setCustom({ width: String(Math.round(width * s)), height: String(Math.round(height * s)) });
              }}
              className={cn(
                "tabular rounded-md border py-1.5 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                scale === s ? "border-brand bg-brand-soft" : "bg-card text-muted-foreground hover:border-brand/50 hover:text-foreground",
              )}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-end gap-1.5">
        <div className="min-w-0 flex-1">
          <Label htmlFor={widthId} className="mb-1 block text-[11px] font-normal text-muted-foreground">
            Width (px)
          </Label>
          <Input id={widthId} dir="ltr" inputMode="numeric" value={scale !== null ? String(outWidth) : custom.width} onChange={(event) => setCustomSide("width", event.target.value)} className="tabular h-8 px-2 text-xs" />
        </div>
        <Button variant="ghost" size="icon" aria-pressed={locked} aria-label={locked ? "Proportions locked. Unlock" : "Proportions unlocked. Lock"} title="Keep proportions" onClick={() => setLocked((v) => !v)}>
          {locked ? <Link2 /> : <Link2Off className="text-muted-foreground" />}
        </Button>
        <div className="min-w-0 flex-1">
          <Label htmlFor={heightId} className="mb-1 block text-[11px] font-normal text-muted-foreground">
            Height (px)
          </Label>
          <Input id={heightId} dir="ltr" inputMode="numeric" value={scale !== null ? String(outHeight) : custom.height} onChange={(event) => setCustomSide("height", event.target.value)} className="tabular h-8 px-2 text-xs" />
        </div>
      </div>
      <BackgroundField transparent={transparent} color={color} onTransparent={setTransparent} onColor={setColor} forceColor={format === "jpeg"} />
      {format !== "png" && (
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] font-medium">Quality</span>
            <span className="tabular text-[13px] text-muted-foreground">{quality}</span>
          </div>
          <Slider className="mt-3" min={40} max={100} step={1} value={[quality]} onValueChange={([value]) => setQuality(value)} aria-label="Quality" />
        </div>
      )}
      {tooLarge && <p translate="no" className="text-xs text-destructive">{t("Browsers cannot draw more than {limit} pixels per side.", { limit: MAX_CANVAS_SIDE.toLocaleString(lang) })}</p>}
      <Button className="w-full bg-brand text-brand-foreground hover:bg-brand/90" onClick={save} disabled={!valid || tooLarge || working}>
        {working ? <Loader2 className="animate-spin" /> : <Download />}
        <span translate="no">{t("Download " + FORMATS.find((f) => f.id === format)!.label)}</span>
        {valid && !tooLarge && (
          <span dir="ltr" className="tabular font-normal opacity-80">
            {outWidth} × {outHeight}
          </span>
        )}
      </Button>
      {last && (
        <p translate="no" className="wrap-anywhere text-xs text-muted-foreground" role="status">
          {t("Saved {file}", { file: last.filename })} · <bdi dir="ltr">{last.details}</bdi>
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

const FAVICON_SIZES: { size: number; file: string; note: string }[] = [
  { size: 16, file: "favicon-16x16.png", note: "Browser tab" },
  { size: 32, file: "favicon-32x32.png", note: "Tab on high-density screens, taskbar" },
  { size: 48, file: "favicon-48x48.png", note: "Windows site shortcut" },
  { size: 96, file: "favicon-96x96.png", note: "Desktop shortcut" },
  { size: 180, file: "apple-touch-icon.png", note: "iPhone and iPad home screen" },
  { size: 192, file: "icon-192.png", note: "Android home screen, web manifest" },
  { size: 512, file: "icon-512.png", note: "Splash screen, web manifest" },
];

function faviconReadme(picked: typeof FAVICON_SIZES) {
  const links = picked.map(({ size, file }) => size === 180
    ? `<link rel="apple-touch-icon" href="/${file}">`
    : `<link rel="icon" href="/${file}" sizes="${size}x${size}" type="image/png">`);
  return [
    t("Favicon set made with SVGSmith"),
    "",
    ...picked.map(({ file, size, note }) => `${file.padEnd(22)} ${size} x ${size}   ${t(note)}`),
    `icon.svg               ${t("vector")}   ${t("Modern browsers")}`,
    "",
    t("Put the files in the root of your site and add this to <head>:"),
    "",
    ...links,
    '<link rel="icon" href="/icon.svg" type="image/svg+xml">',
    "",
  ].join("\n");
}

function FaviconExport({ svg, name }: { svg: string; name: string }) {
  const [chosen, setChosen] = useState<number[]>([16, 32, 48, 180, 192, 512]);
  const [transparent, setTransparent] = useState(true);
  const [color, setColor] = useState("#ffffff");
  const [working, setWorking] = useState(false);
  const uri = useMemo(() => svgDataUri(svg), [svg]);

  const save = async () => {
    setWorking(true);
    try {
      const entries: { name: string; data: string | Uint8Array; store?: boolean }[] = [];
      const picked = FAVICON_SIZES.filter((f) => chosen.includes(f.size));
      for (const item of picked) {
        const canvas = await rasterize(svg, { width: item.size, height: item.size, background: transparent ? null : color, fit: "contain" });
        const blob = await canvasToBlob(canvas, "image/png");
        entries.push({ name: item.file, data: new Uint8Array(await blob.arrayBuffer()), store: true });
      }
      entries.push({ name: "icon.svg", data: svg });
      entries.push({ name: "README.txt", data: faviconReadme(picked) });
      downloadBlob(await buildZip(entries), `${baseName(name)}-favicons.zip`);
      toast.success(<Notice text={() => plural(picked.length, "{count} PNG size and icon.svg zipped", "{count} PNG sizes and icon.svg zipped")} />);
    } catch (error) {
      toast.error(<Problem error={error} fallback="The favicon set could not be created." />);
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className={cn("flex items-end gap-3 rounded-lg border p-3", transparent ? "canvas-checker" : "")} style={transparent ? undefined : { backgroundColor: color }} aria-hidden="true">
        {[16, 32, 48, 64].map((size) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={size} src={uri} alt="" width={size} height={size} style={{ width: size, height: size, objectFit: "contain" }} />
        ))}
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium">Sizes</legend>
        <ul className="space-y-1.5">
          {FAVICON_SIZES.map((item) => {
            const id = `favicon-${item.size}`;
            return (
              <li key={item.size} className="flex items-center gap-2.5">
                <Checkbox
                  id={id}
                  checked={chosen.includes(item.size)}
                  onCheckedChange={(value) => setChosen((list) => (value === true ? [...list, item.size] : list.filter((s) => s !== item.size)))}
                />
                <Label htmlFor={id} className="flex min-w-0 flex-1 items-baseline gap-2 text-[13px] font-normal">
                  <span className="tabular w-16 shrink-0 font-medium">
                    {item.size} × {item.size}
                  </span>
                  <span className="text-xs text-muted-foreground">{item.note}</span>
                </Label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <BackgroundField transparent={transparent} color={color} onTransparent={setTransparent} onColor={setColor} />
      <p className="text-xs leading-snug text-muted-foreground">Artwork that is not square is centred with empty space around it. The ZIP also holds icon.svg and the HTML to paste into your page.</p>
      <Button className="w-full bg-brand text-brand-foreground hover:bg-brand/90" onClick={save} disabled={chosen.length === 0 || working}>
        {working ? <Loader2 className="animate-spin" /> : <FileArchive />} Download favicon set
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

function ReactExport({ svg, name }: { svg: string; name: string }) {
  useLocale();
  const [custom, setCustom] = useState<string | null>(null);
  const [typescript, setTypescript] = useState(true);
  const [spreadProps, setSpreadProps] = useState(true);
  const [currentColor, setCurrentColor] = useState(false);
  const [emSize, setEmSize] = useState(false);
  const nameId = useId();
  const derived = componentName(name);
  const component = custom ?? derived;
  const validName = /^[A-Z][A-Za-z0-9]*$/.test(component);

  const result = useMemo(() => {
    try {
      return { code: toReactComponent(svg, { name: validName ? component : derived, typescript, spreadProps, currentColor, emSize }), error: null };
    } catch (error) {
      return { code: "", error: error instanceof Error ? error.message : "This SVG could not be converted." };
    }
  }, [svg, component, derived, validName, typescript, spreadProps, currentColor, emSize]);

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Label htmlFor={nameId} className="mb-1 block text-[13px] font-medium">
            Component name
          </Label>
          <Input dir="ltr" translate="no" id={nameId} value={component} onChange={(event) => setCustom(event.target.value)} aria-invalid={!validName} spellCheck={false} className="h-8 px-2 font-mono text-xs" />
        </div>
        <Segmented
          label="Language"
          value={typescript ? "tsx" : "jsx"}
          options={[
            { id: "tsx", label: "TSX" },
            { id: "jsx", label: "JSX" },
          ]}
          onChange={(value) => setTypescript(value === "tsx")}
        />
      </div>
      {!validName && <p className="text-xs text-destructive">Use a name that starts with a capital letter and has only letters and digits.</p>}
      <div className="divide-y">
        <CheckRow label="Pass props to <svg>" hint="Lets callers set className, width, aria-label and anything else." checked={spreadProps} onChange={setSpreadProps} />
        <CheckRow label="Use currentColor" hint="Fills and strokes follow the text colour of the parent." checked={currentColor} onChange={setCurrentColor} />
        <CheckRow label="Size with the font (1em)" hint="Replaces the fixed width and height, so the icon scales with the text around it." checked={emSize} onChange={setEmSize} />
      </div>
      {result.error ? (
        <div className="text-xs text-destructive"><Problem error={result.error} fallback="This SVG could not be converted." /></div>
      ) : (
        <>
          <CodeBlock code={result.code} language="code" label={t("React component source")} className="max-h-80" />
          <CopyDownload text={result.code} filename={`${validName ? component : derived}.${typescript ? "tsx" : "jsx"}`} what="Component" />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

function UriExport({ svg, width, height }: { svg: string; width: number; height: number }) {
  useLocale();
  const [encoding, setEncoding] = useState<DataUriEncoding>("url");
  const css = useMemo(() => cssBackground(svg, encoding), [svg, encoding]);
  const img = useMemo(() => imgTag(svg, encoding, width, height), [svg, encoding, width, height]);
  const raw = useMemo(() => dataUri(svg, encoding), [svg, encoding]);
  const blocks = [
    { title: "CSS background-image", code: css, what: "CSS" },
    { title: "<img> tag", code: img, what: "<img> tag" },
    { title: "Data URI on its own", code: raw, what: "Data URI" },
  ];
  return (
    <div className="space-y-4">
      <div>
        <span className="mb-1.5 block text-[13px] font-medium">Encoding</span>
        <Segmented
          label="Encoding"
          value={encoding}
          options={[
            { id: "url", label: "URL-encoded" },
            { id: "base64", label: "Base64" },
          ]}
          onChange={setEncoding}
        />
        <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
          {encoding === "url" ? "Smallest, and it compresses well. Works in every current browser." : "About a third larger, but safe wherever special characters would be a problem."}
        </p>
      </div>
      {blocks.map((block) => (
        <div key={block.title} className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[13px] font-medium">{block.title}</h4>
            <span className="tabular text-xs text-muted-foreground">{formatBytes(block.code.length)}</span>
          </div>
          <CodeBlock code={block.code} language="plain" wrap label={t(block.title)} className="max-h-28" />
          <CopyDownload text={block.code} what={block.what} />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

interface ExportPanelProps {
  /** The optimised markup, or null when the file could not be optimised. */
  svg: string | null;
  name: string;
  width: number;
  height: number;
}

export function ExportPanel({ svg, name, width, height }: ExportPanelProps) {
  const [kind, setKind] = useState<Kind>("image");
  if (svg === null) {
    return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Fix the markup in the code view first. Exports are made from the optimised result.</p>;
  }
  return (
    <div className="space-y-4">
      <Segmented label="Export as" value={kind} options={KINDS} onChange={setKind} />
      {kind === "image" && <ImageExport key={`${width}x${height}`} svg={svg} name={name} width={width} height={height} />}
      {kind === "favicon" && <FaviconExport svg={svg} name={name} />}
      {kind === "react" && <ReactExport key={name} svg={svg} name={name} />}
      {kind === "uri" && <UriExport svg={svg} width={width} height={height} />}
    </div>
  );
}
