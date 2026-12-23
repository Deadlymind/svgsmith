"use client";
import type { CSSProperties } from "react";
import { plural, t } from "@/i18n";
import { amount, changeText } from "@/lib/format";
import { svgDataUri } from "@/lib/svg/raster";
import { useLocale } from "@/use-locale";
import type { roundings, Weighed } from "./proof";

/** Every sample before and after. The bar is the file, the orange part of it what went. */
export function Weights({ rows }: { rows: Weighed[] }) {
  useLocale();
  const most = Math.max(...rows.map(({ before }) => before));
  return (
    <table className="weights">
      <thead>
        <tr>
          <th scope="col">Sample</th>
          <th scope="col">Bytes before</th>
          <th scope="col">Bytes after</th>
          <th scope="col">Difference</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label, before, after }) => (
          <tr key={label} style={{ "--before": before / most, "--after": after / most } as CSSProperties}>
            <th scope="row">{t(label)}</th>
            <td translate="no">{amount(before)}</td>
            <td translate="no">{amount(after)}</td>
            <td translate="no">
              <bdi dir="ltr">{changeText(before, after)}</bdi>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Rounding({ pictures }: { pictures: ReturnType<typeof roundings> }) {
  useLocale();
  return (
    <div className="roundings">
      {pictures.map(({ precision, svg, bytes }) => (
        <figure key={precision}>
          <img src={svgDataUri(svg)} alt={t("An iron-plated rhinoceros")} width={480} height={290} loading="lazy" />
          <figcaption>
            <b>{plural(precision, "{count} decimal", "{count} decimals")}</b> {plural(bytes, "{total} byte", "{total} bytes", { total: amount(bytes) })}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
