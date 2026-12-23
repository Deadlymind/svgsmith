"use client";
import { useState } from "react";
import { t } from "@/i18n";
import { copy, save } from "@/kit";
import { amount } from "@/lib/format";
import { bytesOf } from "@/lib/svg/optimize";
import { describeFinding } from "@/lib/svg/set-words";
import { useLocale } from "@/use-locale";
import type { SmithySet } from "./data";
import { useOpenTool } from "./use-tool-door";

const snippet = `<svg width="24" height="24" aria-hidden="true">\n  <use href="smithy.svg#anvil" />\n</svg>`;

/** Twelve icons on common guides. Four stick out until they are brought into line, then all of them fit into one file. */
export function IconSet({ set }: { set: SmithySet }) {
  useLocale();
  const [matched, setMatched] = useState(false);
  const open = useOpenTool();
  const odd = new Set(set.findings.map(({ id }) => id)).size;
  return (
    <section className="set" aria-labelledby="set-title" data-matched={matched || undefined}>
      <div className="set-head">
        <h2 id="set-title">{matched ? t("Now it is one set") : t("Twelve icons, not quite one set")}</h2>
        <p>{t("SVGSmith compares grid, line width, line ends, colour and optical size, and names every file that differs from the rest.")}</p>
        <button type="button" className="button" onClick={() => setMatched((now) => !now)}>
          {matched ? t("Show them as they came") : t("Make them match")}
        </button>
        <p className="unseen" role="status">
          {matched ? t("All icons match.") : ""}
        </p>
      </div>
      <ul className="set-row">
        {set.before.map(({ name, svg }, index) => {
          const notes = set.findings.filter(({ id }) => id === name);
          return (
            <li key={name} data-odd={notes.length > 0 || undefined}>
              {/* Both are drawings of this page, not files of a visitor. */}
              <span className="set-icon" data-shown={!matched || undefined} dangerouslySetInnerHTML={{ __html: svg }} />
              <span className="set-icon" data-shown={matched || undefined} dangerouslySetInnerHTML={{ __html: set.after[index].svg }} />
              <span className="set-name" translate="no">
                {name.replace(".svg", "")}
              </span>
              <span className="set-note">{matched ? null : notes.map((note) => <span key={note.trait}>{describeFinding(note)}</span>)}</span>
            </li>
          );
        })}
      </ul>
      <div className="set-sprite">
        <p>{matched ? t("All twelve fit into one sprite of {sprite} bytes. As separate files they take {files}.", { sprite: amount(bytesOf(set.sprite)), files: amount(set.files) }) : t("{count} of {all} stand out. Bring them into line, and they leave as one sprite.", { count: amount(odd), all: amount(set.before.length) })}</p>
        <pre dir="ltr" translate="no">
          <code>{snippet}</code>
        </pre>
        <div className="set-doors">
          <button type="button" className="button small" onClick={() => copy(snippet, t("Markup copied"))}>
            Copy
          </button>
          <button type="button" data-once className="button small" onClick={() => save(new Blob([set.sprite], { type: "image/svg+xml" }), "smithy.svg")}>
            Save the sprite
          </button>
          <button
            type="button"
            className="button small"
            onClick={() => open({ files: (matched ? set.after : set.before).map(({ name, svg }) => ({ name, text: svg })) })}
          >
            Open the set in the optimiser
          </button>
        </div>
      </div>
    </section>
  );
}
