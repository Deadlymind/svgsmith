"use client";

import { locale, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import type { Outcome } from "@/lib/svg/optimize";

/** Sonner owns the rendered toast, so subscribe inside its content as well. */
export function Notice({ text }: { text: () => string }) {
  useLocale();
  return <span translate="no">{text()}</span>;
}

// Browser XML diagnostics vary. Keep tag names verbatim and make the original
// diagnostic available for unfamiliar errors without putting it through the dictionary.
function reason(message: string): string | undefined {
  if (locale() === "en") return message;
  const outer = /^The outermost element is <([^>]+)>, not <svg>\.$/.exec(message);
  if (outer) return t("The outermost element is <{tag}>, not <svg>.", { tag: outer[1] });
  const mismatch = /^Opening and ending tag mismatch: (\S+)(?: line \d+)? and (\S+)/i.exec(message);
  if (mismatch) return t("Expected </{open}> but found </{close}>.", { open: mismatch[1], close: mismatch[2] });
  const unfinished = /^Premature end of data in tag (\S+)/i.exec(message);
  if (unfinished) return t("Missing closing tag for <{tag}>.", { tag: unfinished[1] });
  const attr = /^Attribute (\S+) redefined/i.exec(message);
  if (attr) return t("Duplicate attribute: {name}.", { name: attr[1] });
  const prefix = /^Namespace prefix (\S+) .* is not defined/i.exec(message);
  if (prefix) return t("Undeclared namespace prefix: {prefix}.", { prefix: prefix[1] });
  if (/invalid xml char|invalid character|char out of allowed range/i.test(message))
    return t("Invalid XML character.");
  if (/mismatched tag|opening and ending tag mismatch|unexpected close tag/i.test(message))
    return t("The opening and closing tags do not match.");
  if (/premature end|unclosed token|unexpected end|couldn.t find end of start tag|end tag expected|no element found/i.test(message))
    return t("The XML is incomplete. Check for missing closing tags.");
  if (/attributes construct error|attvalue:|specification mandates value|error parsing attribute|attribute without value|unquoted attribute|expected .* after attribute|duplicate attribute/i.test(message))
    return t("Check the attribute names, values and quotation marks.");
  if (/entityref|entity .* not defined|undefined entity|invalid character entity/i.test(message))
    return t("Invalid XML entity. Use &amp; for an ampersand.");
  if (/extra content at the end|junk after document element|multiple root/i.test(message))
    return t("Remove extra content after the closing </svg> tag.");
  if (/invalid element name|invalid tagname|starttag:|start tag expected|invalid token|not well-formed/i.test(message))
    return t("The markup is not well-formed XML.");
  // Fixed errors from the app also include the three known image formats and canvas limit.
  if (/^(?:The |This |That |There |Nothing |Fix |Enter |Canvas )/.test(message)) {
    const translated = t(message);
    if (translated !== message) return translated;
  }
}

export function Problem({ error, fallback }: { error: unknown; fallback: string }) {
  useLocale();
  const original = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const translated = original && reason(original);
  return (
    <div translate="no" className="inline wrap-anywhere">
      {translated || t(fallback)}
      {original && !translated && (
        <details className="mt-1">
          <summary className="cursor-pointer">{t("Technical details")}</summary>
          <bdi dir="auto">{original}</bdi>
        </details>
      )}
    </div>
  );
}

export function Diagnostic({ error, compact }: { error: Extract<Outcome, { status: "error" }>; compact?: boolean }) {
  useLocale();
  const { line, column, stage } = error;
  const prefix = line
    ? column && !compact ? t("Line {line}, column {column}:", { line, column }) : t("Line {line}:", { line })
    : compact ? "" : t(stage === "parse" ? "Invalid SVG:" : "The optimiser stopped:");
  return (
    <>
      {prefix && <span translate="no" className="font-medium">{prefix} </span>}
      <Problem error={error.message} fallback={stage === "parse" ? "The markup is not well-formed XML." : "The optimiser could not process this file."} />
    </>
  );
}
