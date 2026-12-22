"use client";
import { X } from "lucide-react";
import { type RefObject, useState } from "react";
import { t } from "@/i18n";
import { looksLikeSvg, normalizeInput } from "@/lib/svg/parse";

/** For phones, and for people who would rather see what they paste. Ctrl+V anywhere on the page does the same. */
export function PasteDialog({ dialog, onText }: { dialog: RefObject<HTMLDialogElement | null>; onText: (text: string) => void }) {
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <dialog ref={dialog} className="paste" aria-labelledby="paste-title" onClose={() => setWrong(false)} onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}>
      <form
        method="dialog"
        onSubmit={(event) => {
          event.preventDefault();
          if (!looksLikeSvg(text)) return setWrong(true);
          onText(normalizeInput(text));
          setText("");
          dialog.current?.close();
        }}
      >
        <div className="panel-head">
          <h2 id="paste-title">Paste SVG markup</h2>
          <button type="button" className="icon-button" aria-label={t("Close")} onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <textarea
          className="input"
          dir="ltr"
          translate="no"
          rows={10}
          spellCheck={false}
          aria-label={t("SVG markup")}
          aria-invalid={wrong || undefined}
          aria-describedby="paste-note"
          placeholder={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'}
          value={text}
          onChange={(event) => {
            setText(event.currentTarget.value);
            setWrong(false);
          }}
        />
        <p id="paste-note" className={wrong ? "note bad" : "note"} role={wrong ? "alert" : undefined}>
          {wrong ? t("That does not look like SVG markup.") : t("Everything from <svg to </svg>, copied from a page, an editor or a design tool.")}
        </p>
        <button type="submit" className="button main">
          Open pasted markup
        </button>
      </form>
    </dialog>
  );
}
