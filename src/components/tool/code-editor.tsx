"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

import { useDeferredValue, useId, useMemo, useRef } from "react";
import { HIGHLIGHT_LIMIT, highlightCode, highlightXml } from "@/lib/svg/highlight";
import { cn } from "@/lib/utils";

const LINE_HEIGHT = 20;
const PADDING = 12;

function countLines(text: string): number {
  let lines = 1;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) lines++;
  return lines;
}

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  /** 1-based line to mark as the place of a syntax error. */
  errorLine?: number;
  label: string;
  className?: string;
}

/**
 * A small code editor: a transparent <textarea> placed exactly over a coloured <pre>. The text
 * area does all the editing, selection and undo; the layer underneath only supplies colour.
 */
export function CodeEditor({ value, onChange, errorLine, label, className }: CodeEditorProps) {
  useLocale();
  const gutter = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLPreElement>(null);
  const errorId = useId();
  const deferred = useDeferredValue(value);
  const plain = value.length > HIGHLIGHT_LIMIT;
  // The trailing newline keeps the last line of the layer as tall as the text area's.
  const html = useMemo(() => (plain ? "" : `${highlightXml(deferred)}\n`), [deferred, plain]);
  const lines = useMemo(() => countLines(value), [value]);
  const numbers = useMemo(() => Array.from({ length: lines }, (_, i) => i + 1).join("\n"), [lines]);
  const gutterWidth = Math.max(3, String(lines).length) * 8 + 20;

  return (
    <div dir="ltr" className={cn("relative overflow-hidden rounded-lg border bg-card", className)}>
      <div
        ref={gutter}
        aria-hidden="true"
        className="code-layer absolute inset-y-0 left-0 overflow-hidden border-r bg-muted/40 text-right text-muted-foreground/70 select-none"
        style={{ width: gutterWidth, padding: `${PADDING}px 8px ${PADDING}px 0` }}
      >
        <div className="relative">
          {errorLine !== undefined && errorLine >= 1 && errorLine <= lines && (
            <div className="absolute -right-2 left-0 bg-destructive/20" style={{ top: (errorLine - 1) * LINE_HEIGHT, height: LINE_HEIGHT }} />
          )}
          <pre className="relative m-0 pb-10">{numbers}</pre>
        </div>
      </div>
      {!plain && (
        <pre
          ref={backdrop}
          aria-hidden="true"
          className="code-layer pointer-events-none absolute inset-y-0 right-0 m-0 overflow-hidden text-foreground"
          style={{ left: gutterWidth, padding: PADDING }}
          // highlightXml returns nothing but escaped text inside <span> elements.
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )}
      <textarea
        translate="no"
        dir="ltr"
        aria-label={label}
        aria-invalid={errorLine !== undefined}
        aria-describedby={errorLine !== undefined ? errorId : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onScroll={(event) => {
          const { scrollTop, scrollLeft } = event.currentTarget;
          if (backdrop.current) {
            backdrop.current.scrollTop = scrollTop;
            backdrop.current.scrollLeft = scrollLeft;
          }
          if (gutter.current) gutter.current.scrollTop = scrollTop;
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        wrap="off"
        className={cn(
          "code-layer absolute inset-y-0 right-0 resize-none overflow-auto bg-transparent caret-foreground outline-none selection:bg-brand/25 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset",
          plain ? "text-foreground" : "text-transparent",
        )}
        style={{ left: gutterWidth, width: `calc(100% - ${gutterWidth}px)`, padding: PADDING }}
      />
      <span translate="no" id={errorId} className="sr-only">
        {errorLine !== undefined ? t("Syntax error on line {line}", { line: errorLine }) : ""}
      </span>
    </div>
  );
}

interface CodeBlockProps {
  code: string;
  language?: "xml" | "code" | "plain";
  /** Wrap long lines instead of scrolling sideways. Used for data URIs. */
  wrap?: boolean;
  label: string;
  className?: string;
}

/** Read-only, coloured code. Focusable so it can be scrolled from the keyboard. */
export function CodeBlock({ code, language = "xml", wrap = false, label, className }: CodeBlockProps) {
  const html = useMemo(() => {
    if (language === "plain" || code.length > HIGHLIGHT_LIMIT) return null;
    return language === "xml" ? highlightXml(code) : highlightCode(code);
  }, [code, language]);
  const shared = cn(
    "code-layer m-0 overflow-auto rounded-lg border bg-card p-3 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
    wrap && "break-all whitespace-pre-wrap",
    className,
  );
  if (html === null) {
    return (
      <pre dir="ltr" tabIndex={0} role="region" aria-label={label} className={shared}>
        {code}
      </pre>
    );
  }
  return <pre dir="ltr" tabIndex={0} role="region" aria-label={label} className={shared} dangerouslySetInnerHTML={{ __html: html }} />;
}
