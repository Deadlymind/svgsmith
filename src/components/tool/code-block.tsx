"use client";
import { Copy, Download } from "lucide-react";
import { useMemo } from "react";
import { t } from "@/i18n";
import { copy, save } from "@/kit";
import { HIGHLIGHT_LIMIT, highlightCode, highlightXml } from "@/lib/svg/highlight";
import "@/components/parts/code.css";

type Props = {
  title?: string;
  code: string;
  look?: "xml" | "code" | "plain";
  /** Long lines go on in the next one, broken between words or, for data without any, wherever the box ends. */
  wrap?: "words" | "anywhere";
  /** What it is called for screen readers. */
  label: string;
  /** The message once it is copied. */
  copied: string;
  file?: { name: string; type: string };
  small?: boolean;
  /** The code still belongs to the drawing of a moment ago. */
  waiting?: boolean;
};

/** A piece of finished code, to be copied or saved. */
export function CodeBlock({ title, code, look = "xml", wrap, label, copied, file, small = false, waiting = false }: Props) {
  const long = code.length > HIGHLIGHT_LIMIT / 4;
  const html = useMemo(() => (long || look === "plain" ? null : look === "xml" ? highlightXml(code) : highlightCode(code)), [code, look, long]);
  return (
    <div className="block">
      {title ? <h3>{title}</h3> : null}
      <pre dir="ltr" translate="no" data-user-content="" tabIndex={0} role="region" aria-label={label} data-wrap={wrap} data-small={small || undefined}>
        {html === null ? <code>{long ? `${code.slice(0, HIGHLIGHT_LIMIT / 4)}…` : code}</code> : <code dangerouslySetInnerHTML={{ __html: html }} />}
      </pre>
      <div className="row">
        <button type="button" className="button small" disabled={waiting} title={waiting ? t("Optimising…") : undefined} onClick={() => copy(code, copied)}>
          <Copy size={16} aria-hidden="true" />
          Copy
        </button>
        {file ? (
          <button type="button" data-once className="button small" disabled={waiting} title={waiting ? t("Optimising…") : undefined} onClick={() => save(new Blob([code], { type: file.type }), file.name)}>
            <Download size={16} aria-hidden="true" />
            {t("Download {file}", { file: file.name.slice(file.name.lastIndexOf(".")) })}
          </button>
        ) : null}
      </div>
    </div>
  );
}
