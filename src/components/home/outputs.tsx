"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { Marks } from "@/components/parts/marks";
import { copy, save, toast } from "@/kit";
import { amount } from "@/lib/format";
import { componentFile, componentName, type ComponentOptions, toComponent } from "@/lib/svg/components";
import { cssBackground, dataUri } from "@/lib/svg/convert";
import { readDrawing } from "@/lib/svg/drawing";
import { FAVICON_SIZES, faviconFiles } from "@/lib/svg/favicons";
import { buildZip } from "@/lib/svg/files";
import { marksOf } from "@/lib/svg/grips";
import { bytesOf } from "@/lib/svg/optimize";
import { canvasToBlob, rasterize, svgDataUri } from "@/lib/svg/raster";
import { useLocale } from "@/use-locale";
import type { SmithyIcon } from "./data";

const pngSize = 512;
/** So small that single pixels can be seen. */
const pixels = 40;
const box = { x: 0, y: 0, width: 24, height: 24 };

/** The PNG itself, drawn by the same code that writes the file. */
function Pixels({ svg }: { svg: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    rasterize(svg, { width: pixels, height: pixels, background: null }).then(
      (picture) => {
        const target = canvas.current;
        if (!live || !target) return;
        target.width = pixels;
        target.height = pixels;
        target.getContext("2d")?.drawImage(picture, 0, 0);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [svg]);
  return <canvas ref={canvas} className="out-pixels" width={pixels} height={pixels} aria-hidden="true" />;
}

/** A curve from the drawing to each row of files, and on from one file to the next, wherever the layout has put them. */
function Wires() {
  const picture = useRef<SVGSVGElement>(null);
  const [wires, setWires] = useState<string[]>([]);
  useEffect(() => {
    const area = picture.current?.parentElement;
    if (!area) return;
    const draw = () => {
      const zero = area.getBoundingClientRect();
      const from = area.querySelector("[data-from]")?.getBoundingClientRect();
      if (!from) return;
      const ports = [...area.querySelectorAll("[data-port]")].map((port) => port.getBoundingClientRect());
      setWires(
        ports.map((to, index) => {
          const ahead = to.left > from.left;
          const [x2, y2] = [(ahead ? to.left : to.right) - zero.left, to.top + 28 - zero.top];
          const before = ports[index - 1];
          if (before && Math.abs(before.top - to.top) < 4) return `M${(ahead ? before.right : before.left) - zero.left} ${y2}H${x2}`;
          const [x1, y1] = [(ahead ? from.right : from.left) - zero.left, from.top + from.height / 2 - zero.top];
          const reach = (x2 - x1) * 0.55;
          return `M${x1} ${y1}C${x1 + reach} ${y1} ${x2 - reach} ${y2} ${x2} ${y2}`;
        }),
      );
    };
    const watch = new ResizeObserver(draw);
    watch.observe(area);
    return () => watch.disconnect();
  }, []);
  return (
    <svg ref={picture} className="out-wires" aria-hidden="true">
      {wires.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export function Outputs({ icons }: { icons: SmithyIcon[] }) {
  useLocale();
  const [chosen, setChosen] = useState(0);
  const { name, svg } = icons[chosen];
  const base = name.replace(".svg", "");
  const marks = useMemo(() => {
    const drawing = readDrawing(svg);
    return drawing ? marksOf(drawing) : [];
  }, [svg]);
  const options: ComponentOptions = { name: componentName(name), typescript: false, spreadProps: true, currentColor: true, emSize: true };
  const component = toComponent(svg, "react", options);
  const css = cssBackground(svg, "url");
  const fail = () => toast.error(t("The image could not be exported."));
  const png = async () => save(await canvasToBlob(await rasterize(svg, { width: pngSize, height: pngSize, background: null }), "image/png"), `${base}.png`);
  const favicons = async () => save(await buildZip(await faviconFiles(svg, FAVICON_SIZES.map(({ size }) => size), null)), `${base}-favicons.zip`);
  return (
    <section className="outputs" aria-labelledby="outputs-title">
      <Wires />
      <div className="out-from">
        <h2 id="outputs-title">One drawing, five files</h2>
        <div className="out-drawing" dir="ltr" data-from>
          <img src={svgDataUri(svg)} alt="" />
          <Marks marks={marks} box={box} />
        </div>
        <fieldset className="out-pick">
          <legend>Choose the drawing</legend>
          {icons.map((icon, index) => (
            <label key={icon.name} title={icon.name}>
              <input type="radio" name="drawing" checked={index === chosen} onChange={() => setChosen(index)} aria-label={icon.name.replace(".svg", "")} />
              <img src={svgDataUri(icon.svg)} alt="" />
            </label>
          ))}
        </fieldset>
      </div>
      <ul className="out-files">
        <li className="out-svg" data-port>
          <h3 translate="no">{name}</h3>
          <p>{t("{size} bytes, sharp at any size", { size: amount(bytesOf(svg)) })}</p>
          <pre dir="ltr" translate="no">
            <code>{svg}</code>
          </pre>
          <button type="button" data-once className="button small" onClick={() => save(new Blob([svg], { type: "image/svg+xml" }), name)}>
            Download SVG
          </button>
        </li>
        <li className="out-png" data-port>
          <h3 translate="no">{`${base}.png`}</h3>
          <Pixels svg={svg} />
          <p>{t("Any size up to 8 times, here {size} pixels", { size: amount(pngSize) })}</p>
          <button type="button" data-once className="button small" onClick={() => void png().catch(fail)}>
            Download PNG
          </button>
        </li>
        <li className="out-jsx" data-port>
          <h3 translate="no">{componentFile(options, "react")}</h3>
          <p>React, or the same drawing for Vue, Svelte and Android</p>
          <pre dir="ltr" translate="no" tabIndex={0} role="region" aria-label={t("Component code")}>
            <code>{component}</code>
          </pre>
          <button type="button" className="button small" onClick={() => copy(component, t("Component copied"))}>
            Copy
          </button>
        </li>
        <li className="out-css" data-port>
          <h3>CSS background</h3>
          <p className="out-live" style={{ backgroundImage: `url("${dataUri(svg, "url")}")` }}>
            This line wears the drawing as its background.
          </p>
          <pre dir="ltr" translate="no">
            <code>{css}</code>
          </pre>
          <button type="button" className="button small" onClick={() => copy(css, t("CSS copied"))}>
            Copy
          </button>
        </li>
        <li className="out-icons" data-port>
          <h3>Favicon set</h3>
          <div className="out-sizes" aria-hidden="true">
            {[16, 32, 48, 96].map((size) => (
              <img key={size} src={svgDataUri(svg)} alt="" width={size} height={size} />
            ))}
          </div>
          <p>{t("{count} sizes and the lines for your page, in one ZIP", { count: FAVICON_SIZES.length })}</p>
          <button type="button" data-once className="button small" onClick={() => void favicons().catch(fail)}>
            Download favicon set
          </button>
        </li>
      </ul>
    </section>
  );
}
