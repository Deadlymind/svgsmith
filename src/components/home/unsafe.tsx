"use client";
import { Fragment, type ReactNode } from "react";
import { t } from "@/i18n";
import { UNSAFE_MARKUP } from "@/lib/svg/samples";
import { unsafeParts } from "@/lib/svg/sanitize";
import { localizedReport } from "@/lib/svg/summary";
import { useLocale } from "@/use-locale";

const parts = unsafeParts(UNSAFE_MARKUP);
const report = { scripts: 0, handlers: 0, external: 0 };
for (const { kind } of parts) report[kind] += 1;

/** A hostile file with everything struck out that the optimiser takes out of it. */
export function Unsafe() {
  useLocale();
  const pieces: ReactNode[] = [];
  let done = 0;
  for (const { from, to } of parts) {
    pieces.push(<Fragment key={from}>{UNSAFE_MARKUP.slice(done, from)}</Fragment>, <del key={`${from}-out`}>{UNSAFE_MARKUP.slice(from, to)}</del>);
    done = to;
  }
  return (
    <section className="unsafe" aria-labelledby="unsafe-title">
      <div className="unsafe-text">
        <h2 id="unsafe-title">An SVG can carry more than a picture</h2>
        <p>Scripts, handlers and links to other servers travel in the same file. Here every file is shown as an image, in which none of that can run or load, and all of it is struck out of the result.</p>
        <p>{t("This sample file tries it with {list}.", { list: localizedReport(report) })}</p>
      </div>
      <pre dir="ltr" translate="no">
        <code>
          {pieces}
          {UNSAFE_MARKUP.slice(done).trimEnd()}
        </code>
      </pre>
    </section>
  );
}
