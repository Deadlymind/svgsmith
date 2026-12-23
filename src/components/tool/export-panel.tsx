"use client";
import { Download, FileArchive, Link2, Link2Off, type LucideIcon } from "lucide-react";
import { type ReactNode, useId, useMemo, useState } from "react";
import { plural, t } from "@/i18n";
import { save, toast } from "@/kit";
import { NumberField } from "@/components/parts/number-field";
import { TextField } from "@/components/parts/text-field";
import { amount } from "@/lib/format";
import { drawableName, type Loss, toVectorDrawable } from "@/lib/svg/android";
import { componentFile, componentName, type ComponentOptions, type Framework, toComponent } from "@/lib/svg/components";
import { cssBackground, dataUri, type DataUriEncoding, imgTag } from "@/lib/svg/convert";
import { FAVICON_SIZES, faviconFiles, type FaviconSize } from "@/lib/svg/favicons";
import { baseName, buildZip, uniqueNames } from "@/lib/svg/files";
import { canvasToBlob, MAX_CANVAS_SIDE, rasterize, svgDataUri } from "@/lib/svg/raster";
import { useLocale } from "@/use-locale";
import type { Ready } from "./actions";
import { Broken } from "./broken";
import { CodeBlock } from "./code-block";
import { useKept } from "./use-kept";

export type Kind = "image" | "favicons" | "component" | "android" | "uri";
export const KINDS: { id: Kind; label: string }[] = [
  { id: "image", label: "Image" },
  { id: "component", label: "Component" },
  { id: "uri", label: "Data URI" },
  { id: "favicons", label: "Favicons" },
  { id: "android", label: "Android" },
];

type Paint = { clear: boolean; colour: string };
/** Says what went wrong, in the language of the page when it has the words. */
const complain = (error: unknown, fallback: string) => toast.error(t(fallback), error instanceof Error && error.message ? { description: t(error.message) } : undefined);

function Background({ paint, onPaint, never = false }: { paint: Paint; onPaint: (paint: Paint) => void; never?: boolean }) {
  const id = useId();
  const clear = paint.clear && !never;
  return (
    <fieldset className="field">
      <legend>Background</legend>
      <div className="row">
        <div className="choice">
          <label>
            <input type="radio" name={id} checked={clear} disabled={never} onChange={() => onPaint({ ...paint, clear: true })} />
            <span>Transparent</span>
          </label>
          <label>
            <input type="radio" name={id} checked={!clear} onChange={() => onPaint({ ...paint, clear: false })} />
            <span>Colour</span>
          </label>
        </div>
        <span className="swatch" data-off={clear || undefined}>
          <i style={{ background: paint.colour }} />
          <input type="color" value={paint.colour} aria-label={t("Background colour")} onChange={(event) => onPaint({ clear: false, colour: event.currentTarget.value })} />
        </span>
      </div>
      {never && paint.clear ? <p className="note">JPEG has no transparency, so the colour is used.</p> : null}
    </fieldset>
  );
}

const FORMATS = [
  { id: "png", label: "PNG", go: "Download PNG", type: "image/png", ending: "png" },
  { id: "jpeg", label: "JPEG", go: "Download JPEG", type: "image/jpeg", ending: "jpg" },
  { id: "webp", label: "WebP", go: "Download WebP", type: "image/webp", ending: "webp" },
] as const;
const SCALES = [1, 2, 3, 4, 6, 8];

type OutProps = {
  icon: LucideIcon;
  waiting: boolean;
  busy?: boolean;
  /** Why it cannot be done as chosen. */
  wrong?: string | null;
  onGo: () => void;
  children: ReactNode;
};

/** The way out stays in sight, however long the choices above it are. It opens once every file is finished. */
const Out = ({ icon: Icon, waiting, busy = false, wrong = null, onGo, children }: OutProps) => (
  <div className="export-out">
    {wrong ? <p className="note bad">{wrong}</p> : null}
    <button type="button" data-once className="button wide" disabled={busy || waiting || wrong !== null} aria-busy={busy || waiting} title={waiting ? t("Optimising…") : undefined} onClick={onGo}>
      <Icon size={18} aria-hidden="true" />
      {children}
    </button>
  </div>
);

type Drawing = Pick<Props, "files" | "waiting">;
/** Pixels as they were typed. A side that was not typed follows from the proportions of the drawing. */
type Typed = { width?: number; height?: number };

function ImageExport({ files, waiting }: Drawing) {
  const [format, setFormat] = useKept<(typeof FORMATS)[number]>("image-format", FORMATS[0]);
  const [scale, setScale] = useKept<number | null>("image-scale", 2);
  const [typed, setTyped] = useKept<Typed>("image-typed", {});
  const [locked, setLocked] = useKept("image-locked", true);
  const [paint, setPaint] = useKept<Paint>("image-paint", { clear: true, colour: "#ffffff" });
  const [quality, setQuality] = useKept("image-quality", 90);
  const [busy, setBusy] = useState(false);
  const id = useId();
  const one = files.length === 1;
  // Pixels are typed for one drawing. A set of them has no common size.
  const factor = scale ?? (one ? null : 1);
  const sizeOf = ({ result: { dimensions } }: Ready) => {
    const own = factor === null ? typed : {};
    const by = factor ?? (own.width ? own.width / dimensions.width : own.height ? own.height / dimensions.height : 1);
    const side = (value: number) => Math.max(1, Math.round(value * by));
    return { width: own.width ?? side(dimensions.width), height: own.height ?? side(dimensions.height) };
  };
  const size = sizeOf(files[0]);
  const tooLarge = files.some((file) => Math.max(sizeOf(file).width, sizeOf(file).height) > MAX_CANVAS_SIDE);
  const set = (which: "width" | "height", value: number) => {
    setTyped(locked ? { [which]: value } : { ...size, [which]: value });
    setScale(null);
  };
  const make = async () => {
    setBusy(true);
    try {
      const background = format.id === "jpeg" || !paint.clear ? paint.colour : null;
      const pictures: Blob[] = [];
      for (const file of files) {
        // Two sides of different proportions leave room around the drawing instead of stretching it.
        const canvas = await rasterize(file.result.output, { ...sizeOf(file), background, fit: "contain" });
        pictures.push(await canvasToBlob(canvas, format.type, format.id === "png" ? undefined : quality / 100));
      }
      const suffix = factor === null ? `-${size.width}x${size.height}` : factor === 1 ? "" : `@${factor}x`;
      const names = uniqueNames(files.map(({ item }) => `${baseName(item.name)}${suffix}.${format.ending}`));
      if (pictures.length === 1) save(pictures[0], names[0]);
      else save(await buildZip(await Promise.all(pictures.map(async (picture, index) => ({ name: names[index], data: new Uint8Array(await picture.arrayBuffer()), store: true })))), `svgsmith-${format.id}.zip`);
    } catch (error) {
      complain(error, "The image could not be exported.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <fieldset className="field">
        <legend>Image format</legend>
        <div className="choice">
          {FORMATS.map((one) => (
            <label key={one.id}>
              <input type="radio" name={`${id}-format`} checked={format === one} onChange={() => setFormat(one)} />
              <span translate="no">{one.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>Scale</legend>
        <div className="choice">
          {SCALES.map((times) => (
            <label key={times}>
              <input type="radio" name={`${id}-scale`} checked={factor === times} onChange={() => setScale(times)} />
              <span translate="no">{`${times}×`}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {one ? (
        <div className="pixels">
          <label>
            <span>Width (px)</span>
            <NumberField value={size.width} min={1} max={MAX_CANVAS_SIDE} onValue={(value) => set("width", value)} />
          </label>
          <button type="button" className="icon-button" aria-pressed={locked} aria-label={locked ? t("Proportions locked. Unlock") : t("Proportions unlocked. Lock")} title={locked ? t("Proportions locked. Unlock") : t("Proportions unlocked. Lock")} onClick={() => setLocked(!locked)}>
            {locked ? <Link2 size={18} aria-hidden="true" /> : <Link2Off size={18} aria-hidden="true" />}
          </button>
          <label>
            <span>Height (px)</span>
            <NumberField value={size.height} min={1} max={MAX_CANVAS_SIDE} onValue={(value) => set("height", value)} />
          </label>
        </div>
      ) : null}
      <Background paint={paint} onPaint={setPaint} never={format.id === "jpeg"} />
      {format.id === "png" ? null : (
        <div className="field">
          <label htmlFor={`${id}-quality`}>Quality</label>
          <div className="row">
            <input type="range" className="grow" min={40} max={100} value={quality} aria-label={t("Quality")} onChange={(event) => setQuality(Number(event.currentTarget.value))} />
            <NumberField id={`${id}-quality`} value={quality} min={40} max={100} onValue={setQuality} />
          </div>
        </div>
      )}
      {files.some(({ result }) => result.moving) ? <p className="note">Pictures show the drawing at rest, without its animation.</p> : null}
      <Out icon={Download} waiting={waiting} busy={busy} wrong={tooLarge ? t("Browsers cannot draw more than {limit} pixels per side.", { limit: amount(MAX_CANVAS_SIDE) }) : null} onGo={() => void make()}>
        {one ? t(format.go) : plural(files.length, "Download {count} image", "Download {count} images")}
        {one ? <span dir="ltr">{`${amount(size.width)} × ${amount(size.height)}`}</span> : null}
      </Out>
    </>
  );
}

function FaviconExport({ files: [{ item, result }], waiting }: Drawing) {
  const [chosen, setChosen] = useKept<FaviconSize[]>("favicon-sizes", [16, 32, 48, 180, 192, 512]);
  const [paint, setPaint] = useKept<Paint>("favicon-paint", { clear: true, colour: "#ffffff" });
  const [busy, setBusy] = useState(false);
  const { width, height } = result.dimensions;
  const make = async () => {
    setBusy(true);
    try {
      save(await buildZip(await faviconFiles(result.output, chosen, paint.clear ? null : paint.colour)), `${baseName(item.name)}-favicons.zip`);
    } catch (error) {
      complain(error, "The favicon set could not be created.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="favicon-row checks" style={paint.clear ? undefined : { background: paint.colour }} aria-hidden="true">
        {[16, 32, 48, 96].map((size) => (
          <img key={size} src={svgDataUri(result.output)} alt="" width={size} height={size} />
        ))}
      </div>
      <fieldset className="field">
        <legend>Sizes</legend>
        <ul className="ticks">
          {FAVICON_SIZES.map(({ size, note }) => (
            <li key={size}>
              <label>
                <input type="checkbox" checked={chosen.includes(size)} onChange={(event) => setChosen(event.currentTarget.checked ? [...chosen, size] : chosen.filter((one) => one !== size))} />
                <b dir="ltr" translate="no">{`${size} × ${size}`}</b>
                <span>{t(note)}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <Background paint={paint} onPaint={setPaint} />
      <p className="note">
        {Math.abs(width / height - 1) > 0.01 ? t("The drawing is not square: it is centred with empty space around it.") : null} {paint.clear && chosen.includes(180) ? t("The iPhone icon gets a white background, because iPhones paint see-through icons black.") : null}
      </p>
      <Out icon={FileArchive} waiting={waiting} busy={busy} wrong={chosen.length ? null : t("Choose at least one size.")} onGo={() => void make()}>
        {t("Download favicon set")}
      </Out>
    </>
  );
}

const FRAMEWORKS: { id: Framework; label: string }[] = [
  { id: "react", label: "React" },
  { id: "vue", label: "Vue" },
  { id: "svelte", label: "Svelte" },
];

function ComponentExport({ files, waiting }: Drawing) {
  const [{ item, result }] = files;
  const [framework, setFramework] = useKept<Framework>("component-framework", "react");
  const [own, setOwn] = useKept<string | null>(`component-name-${item.id}`, null);
  const [options, setOptions] = useKept<Omit<ComponentOptions, "name">>("component-options", { typescript: true, spreadProps: true, currentColor: false, emSize: false });
  const id = useId();
  const name = files.length === 1 ? (own ?? componentName(item.name)) : componentName(item.name);
  const valid = /^[A-Z][A-Za-z0-9]*$/.test(name);
  const { code, wrong } = useMemo(() => {
    try {
      return { code: toComponent(result.output, framework, { ...options, name }), wrong: null };
    } catch (error) {
      return { code: "", wrong: error instanceof Error ? error.message : "This SVG could not be converted." };
    }
  }, [result.output, framework, options, name]);
  const all = async () => {
    try {
      const parts = files.map((file) => {
        const about = { ...options, name: componentName(file.item.name) };
        return { name: componentFile(about, framework), data: toComponent(file.result.output, framework, about) };
      });
      const names = uniqueNames(parts.map((part) => part.name));
      save(await buildZip(parts.map((part, index) => ({ ...part, name: names[index] }))), `svgsmith-${framework}.zip`);
    } catch (error) {
      complain(error, "The ZIP could not be created.");
    }
  };
  const tick = (key: keyof typeof options, label: string, hint: string) => (
    <label className="switch">
      <input type="checkbox" role="switch" checked={options[key]} onChange={(event) => setOptions({ ...options, [key]: event.currentTarget.checked })} />
      <span>{t(label)}</span>
      <small>{t(hint)}</small>
    </label>
  );
  return (
    <>
      <fieldset className="field">
        <legend>Framework</legend>
        <div className="choice">
          {FRAMEWORKS.map((one) => (
            <label key={one.id}>
              <input type="radio" name={`${id}-framework`} checked={framework === one.id} onChange={() => setFramework(one.id)} />
              <span translate="no">{one.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {files.length === 1 ? (
        <div className="field">
          <label htmlFor={`${id}-name`}>Component name</label>
          <TextField id={`${id}-name`} dir="ltr" translate="no" data-user-content="" spellCheck={false} value={name} aria-invalid={!valid || undefined} onValue={setOwn} />
          {valid ? null : <p className="note bad">Use a name that starts with a capital letter and has only letters and digits.</p>}
        </div>
      ) : null}
      <div className="switches">
        {tick("typescript", "TypeScript", "Off writes plain JavaScript.")}
        {tick("spreadProps", "Pass props to <svg>", "Lets callers set a class, a width or any other attribute.")}
        {tick("currentColor", "Use currentColor", "Fills and strokes follow the text colour of the parent.")}
        {tick("emSize", "Size with the font (1em)", "Replaces the fixed width and height, so the icon scales with the text around it.")}
      </div>
      {wrong ? (
        <p className="note bad">{t(wrong)}</p>
      ) : files.length === 1 ? (
        <CodeBlock waiting={waiting} code={code} look="code" label={t("Component code")} copied={t("Component copied")} file={{ name: componentFile({ ...options, name }, framework), type: "text/plain" }} />
      ) : (
        <Out icon={FileArchive} waiting={waiting} onGo={() => void all()}>
          {plural(files.length, "Download {count} component", "Download {count} components")}
        </Out>
      )}
    </>
  );
}

const LOSSES: Record<Loss, string> = {
  text: "Text, pictures and repeated symbols were left out.",
  placed: "Shapes that a style moves or sizes were left out.",
  motion: "The animation was left out.",
  clipping: "Some of the clipping was left out.",
  masks: "Masks were left out.",
  filters: "Filters were left out.",
  patterns: "Patterns were left out.",
  gradients: "Some round gradients look different: Android starts them all in their middle.",
  dashes: "Dashed lines became solid.",
  strokes: "Some lines were stretched. They now have the same width all along.",
  markers: "Arrowheads and other markers were left out.",
  blending: "Blend modes were left out.",
  opacity: "Overlapping shapes that are see-through together now show through each other.",
  colours: "A colour that depends on the page became black.",
  rules: "Some rules of the style sheet were left out, for example those for a dark theme.",
  long: "One path has more than 32,767 characters. Android's build tools refuse that.",
  nothing: "There is nothing in this file that Android can draw.",
};

function AndroidExport({ files, waiting }: Drawing) {
  const all = useMemo(() => files.map(({ item, result }) => ({ name: `${drawableName(item.name)}.xml`, ...toVectorDrawable(result.output) })), [files]);
  const lost = [...new Set(all.flatMap((one) => one.lost))];
  const zip = async () => {
    const names = uniqueNames(all.map(({ name }) => name));
    save(await buildZip(all.map(({ xml }, index) => ({ name: names[index], data: xml }))), "svgsmith-android.zip");
  };
  return (
    <>
      <p className="note">A VectorDrawable for res/drawable. Its format knows paths, groups, strokes and gradients, and little else.</p>
      {lost.map((loss) => (
        <p key={loss} className="note bad">
          {t(LOSSES[loss])}
        </p>
      ))}
      {files.length === 1 ? (
        <CodeBlock waiting={waiting} code={all[0].xml} label={t("VectorDrawable code")} copied={t("VectorDrawable copied")} file={{ name: all[0].name, type: "text/xml" }} />
      ) : (
        <Out icon={FileArchive} waiting={waiting} onGo={() => void zip().catch((error: unknown) => complain(error, "The ZIP could not be created."))}>
          {plural(files.length, "Download {count} drawable", "Download {count} drawables")}
        </Out>
      )}
    </>
  );
}

function UriExport({ files: [{ result }], waiting }: Drawing) {
  const [encoding, setEncoding] = useKept<DataUriEncoding>("uri-encoding", "url");
  const id = useId();
  const { output, dimensions } = result;
  return (
    <>
      <fieldset className="field">
        <legend>Encoding</legend>
        <div className="choice">
          <label>
            <input type="radio" name={id} checked={encoding === "url"} onChange={() => setEncoding("url")} />
            <span>URL-encoded</span>
          </label>
          <label>
            <input type="radio" name={id} checked={encoding === "base64"} onChange={() => setEncoding("base64")} />
            <span translate="no">Base64</span>
          </label>
        </div>
        <p className="note">URL-encoded is shorter, and stays readable in your style sheet.</p>
      </fieldset>
      <CodeBlock waiting={waiting} title="CSS background" code={cssBackground(output, encoding)} look="plain" wrap="anywhere" small label={t("CSS background")} copied={t("CSS copied")} />
      <CodeBlock waiting={waiting} title="<img> tag" code={imgTag(output, encoding, dimensions.width, dimensions.height)} look="plain" wrap="anywhere" small label={t("<img> tag")} copied={t("<img> tag copied")} />
      <CodeBlock waiting={waiting} title="Data URI on its own" code={dataUri(output, encoding)} look="plain" wrap="anywhere" small label={t("Data URI on its own")} copied={t("Data URI copied")} />
    </>
  );
}

type Props = {
  files: Ready[];
  /** Some of the results are still those of a moment ago. */
  waiting: boolean;
  /** Names of files that cannot take part. */
  broken: readonly string[];
  kind: Kind;
  onKind: (kind: Kind) => void;
  set: boolean;
  reason: string;
};

export function ExportPanel({ files, waiting, broken, kind, onKind, set, reason }: Props) {
  useLocale();
  // A favicon and a data URI belong to one drawing.
  const kinds = set ? KINDS.filter(({ id }) => id !== "favicons" && id !== "uri") : KINDS;
  const now = kinds.some(({ id }) => id === kind) ? kind : "image";
  return (
    <>
      <div className="panel-head">
        <h2>Export</h2>
      </div>
      <fieldset className="choice">
        <legend className="unseen">What to export</legend>
        {kinds.map(({ id, label }) => (
          <label key={id}>
            <input type="radio" name="export-kind" checked={now === id} onChange={() => onKind(id)} />
            <span>{t(label)}</span>
          </label>
        ))}
      </fieldset>
      {files.length ? (
        <div className="export">
          <Broken names={broken} />
          {now === "image" ? <ImageExport files={files} waiting={waiting} /> : null}
          {now === "favicons" ? <FaviconExport files={files} waiting={waiting} /> : null}
          {now === "component" ? <ComponentExport key={files[0].item.id} files={files} waiting={waiting} /> : null}
          {now === "android" ? <AndroidExport files={files} waiting={waiting} /> : null}
          {now === "uri" ? <UriExport files={files} waiting={waiting} /> : null}
        </div>
      ) : (
        <p className="note">{reason}</p>
      )}
    </>
  );
}
