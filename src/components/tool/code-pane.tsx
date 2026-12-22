"use client";
import { type CSSProperties, type RefObject, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { t } from "@/i18n";
import { amount } from "@/lib/format";
import { HIGHLIGHT_LIMIT, highlightXml } from "@/lib/svg/highlight";
import { hotDigitsAround } from "@/lib/svg/hot";
import { changedPart, lineOf } from "@/lib/svg/text-diff";
import "@/components/parts/code.css";

const LINE = 20;
const RIM = 12;
/** A longer text is shown up to here. The files themselves are always whole. */
const SHOWN = 160_000;

export type Part = { from: number; to: number } | null;

function countLines(text: string): number {
  let lines = 1;
  for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) lines += 1;
  return lines;
}

type EditorProps = {
  value: string;
  onChange: (value: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Counted from 1. */
  errorLine?: number;
  errorId?: string;
  label: string;
  /** The element that is chosen on the artboard. */
  part: Part;
  field: RefObject<HTMLTextAreaElement | null>;
};

/**
 * A text area lies exactly over a coloured copy of its text. The text area does the editing, the copy the
 * colours. Undo belongs to the app, so that typing and dragging points can be taken back in turn.
 */
export function Editor({ value, onChange, onUndo, onRedo, errorLine, errorId, label, part, field: area }: EditorProps) {
  const numbers = useRef<HTMLPreElement>(null);
  const colours = useRef<HTMLPreElement>(null);
  const typed = useRef(value);
  const shown = useDeferredValue(value);
  const plain = value.length > HIGHLIGHT_LIMIT;
  const [from, to] = part && shown === value ? [part.from, part.to] : [0, 0];
  const html = useMemo(() => {
    if (plain) return "";
    // The line break at the end keeps the copy as tall as the text area.
    if (!to) return `${highlightXml(shown)}\n`;
    return `${highlightXml(shown.slice(0, from))}<mark>${highlightXml(shown.slice(from, to))}</mark>${highlightXml(shown.slice(to))}\n`;
  }, [shown, plain, from, to]);
  const lines = useMemo(() => countLines(value), [value]);
  const gutter = `${Math.max(2, String(lines).length)}ch`;

  const follow = () => {
    const { scrollTop, scrollLeft } = area.current as HTMLTextAreaElement;
    if (colours.current) colours.current.style.translate = `${-scrollLeft}px ${-scrollTop}px`;
    if (numbers.current) numbers.current.style.translate = `0 ${-scrollTop}px`;
  };
  // Text that was not typed here comes from undo or from the artboard. The caret goes to what changed.
  useLayoutEffect(() => {
    const field = area.current;
    if (!field || typed.current === value) return;
    const { to: end } = changedPart(typed.current, value);
    typed.current = value;
    if (document.activeElement === field) field.setSelectionRange(end, end);
  }, [area, value]);
  // Keeps the chosen element in sight.
  useEffect(() => {
    const field = area.current;
    if (!field || !to || document.activeElement === field) return;
    const { line, column } = lineOf(field.value, from);
    const top = line * LINE;
    if (top < field.scrollTop || top > field.scrollTop + field.clientHeight - 3 * LINE) field.scrollTo({ top: Math.max(0, top - field.clientHeight / 3) });
    const pen = document.createElement("canvas").getContext("2d");
    if (pen) {
      pen.font = getComputedStyle(field).font;
      const left = column * pen.measureText("0").width;
      if (left < field.scrollLeft || left > field.scrollLeft + field.clientWidth * 0.7) field.scrollTo({ left: Math.max(0, left - 24) });
    }
  }, [area, from, to]);
  // "Undo" in the context menu of the text area would only know about the typing in it.
  const back = useRef({ onUndo, onRedo });
  useEffect(() => {
    back.current = { onUndo, onRedo };
  });
  useEffect(() => {
    const field = area.current;
    const before = (event: InputEvent) => {
      if (event.inputType !== "historyUndo" && event.inputType !== "historyRedo") return;
      event.preventDefault();
      if (event.inputType === "historyUndo") back.current.onUndo();
      else back.current.onRedo();
    };
    field?.addEventListener("beforeinput", before);
    return () => field?.removeEventListener("beforeinput", before);
  }, [area]);

  return (
    <div className="editor" dir="ltr" style={{ "--gutter-width": gutter } as CSSProperties}>
      <div className="editor-numbers" aria-hidden="true">
        <pre ref={numbers}>
          {errorLine !== undefined && errorLine >= 1 && errorLine <= lines ? <i style={{ top: RIM + (errorLine - 1) * LINE }} /> : null}
          {Array.from({ length: Math.min(lines, 20_000) }, (_, index) => index + 1).join("\n")}
        </pre>
      </div>
      <div className="editor-text" data-plain={plain || undefined}>
        {plain ? null : (
          // highlightXml returns nothing but escaped text in <span> elements.
          <pre ref={colours} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />
        )}
        <textarea
          ref={area}
          translate="no"
          data-user-content=""
          aria-label={label}
          aria-invalid={errorLine !== undefined || undefined}
          aria-describedby={errorId}
          value={value}
          onChange={(event) => {
            typed.current = event.currentTarget.value;
            onChange(event.currentTarget.value);
          }}
          onScroll={follow}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          wrap="off"
        />
      </div>
    </div>
  );
}

/** The optimised markup. The digits that one decimal less would take away are hot, the chosen element is set off. */
export function Output({ text, decimals, part, label }: { text: string; decimals: number; part: Part; label: string }) {
  const frame = useRef<HTMLPreElement>(null);
  const [from, to] = part ? [part.from, Math.min(part.to, SHOWN)] : [0, 0];
  const html = useMemo(() => hotDigitsAround(text.slice(0, SHOWN), decimals, to > from ? { from, to } : null), [text, decimals, from, to]);
  useEffect(() => {
    const [box, mark] = [frame.current, frame.current?.querySelector("mark")];
    if (!box || !mark) return;
    const [top, height] = [mark.offsetTop, Math.min(mark.offsetHeight, box.clientHeight / 2)];
    if (top < box.scrollTop || top + height > box.scrollTop + box.clientHeight) box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3) });
  }, [html]);
  return (
    <>
      <pre ref={frame} className="output" dir="ltr" translate="no" data-user-content="" tabIndex={0} role="region" aria-label={label}>
        {/* Escaped in hotDigits: whatever the markup says, it stays text. */}
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
      {text.length > SHOWN ? <p className="output-more">{t("Shown are the first {count} characters. Copy and download take the whole file.", { count: amount(SHOWN) })}</p> : null}
    </>
  );
}
