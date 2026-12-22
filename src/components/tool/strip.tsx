"use client";
import { ChevronsUpDown, Copy, Download, FolderOpen, Redo2, Undo2 } from "lucide-react";
import { plural, t } from "@/i18n";
import { SendMenu } from "@/kit";
import { Spotted, weightStyle } from "@/components/parts/figure";
import { TextField } from "@/components/parts/text-field";
import { amount, changeText } from "@/lib/format";
import { nameOf, type Actions, type Ready } from "./actions";
import { Menu } from "./menu";
import type { Results } from "./use-results";
import type { Desk } from "./use-work";

export type Weight = { before: number; after: number };

/** What the file weighs now. The figure itself gets thinner as the file gets lighter. */
function Scales({ weight: { before, after }, busy }: { weight: Weight; busy: boolean }) {
  const figure = amount(after);
  return (
    <p className="weight" aria-busy={busy} title={t("{before} bytes before, {after} after", { before: amount(before), after: figure })}>
      <span className="weight-now">
        <Spotted text={plural(after, "{total} byte", "{total} bytes", { total: figure })} value={figure}>
          <strong style={weightStyle(after, before * 0.2, before)}>{figure}</strong>
        </Spotted>
      </span>
      <span className="weight-was">
        <Spotted text={t("{change} from {bytes}", { change: changeText(before, after), bytes: amount(before) })} value={changeText(before, after)}>
          <b dir="ltr">{changeText(before, after)}</b>
        </Spotted>
      </span>
    </p>
  );
}

type Props = { desk: Desk; results: Results; weight: Weight | null; ready: Ready[]; actions: Actions; onOpen: () => void };

/** Always the same row: the file on the left, what it weighs and the ways out on the right. */
export function Strip({ desk, results, weight, ready, actions, onOpen }: Props) {
  const { work, item, history } = desk;
  const { items } = work;
  const set = !item && items.length > 1;
  return (
    <div className="strip">
      <div className="strip-file">
        <button type="button" className="button small strip-open" onClick={onOpen} title={t("Open SVG files")}>
          <FolderOpen size={18} aria-hidden="true" />
          <span>Open</span>
        </button>
        {item ? (
          <TextField
            className="strip-name"
            data-user-content=""
            translate="no"
            spellCheck={false}
            aria-label={t("Name of the file")}
            size={Math.min(26, Math.max(10, item.name.length))}
            value={item.name}
            onValue={(name) => desk.rename(item.id, name)}
            onBlurCapture={() => {
              if (!item.name.trim()) desk.rename(item.id, "untitled.svg");
            }}
          />
        ) : (
          <strong className="strip-name">{items.length ? plural(items.length, "All {count} file", "All {count} files") : t("Nothing open")}</strong>
        )}
        {items.length > 1 ? (
          <Menu label={t("Switch to another file")} button={<ChevronsUpDown size={18} aria-hidden="true" />}>
            {(close) => (
              <ul>
                <li>
                  <button type="button" aria-current={!item || undefined} onClick={() => (desk.show(null), close())}>
                    <b>{t("All files as a set")}</b>
                  </button>
                </li>
                {items.map((one) => {
                  const last = results.last(one);
                  return (
                    <li key={one.id}>
                      <button type="button" aria-current={one.id === work.active || undefined} onClick={() => (desk.show(one.id), close())}>
                        <span data-user-content="" translate="no">
                          {one.name}
                        </span>
                        {last ? <small>{amount(last.after.raw)}</small> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Menu>
        ) : null}
        <span className="strip-history">
          <button type="button" className="icon-button" aria-label={t("Undo")} title={t("Undo")} disabled={!history.canUndo} onClick={history.undo}>
            <Undo2 size={20} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label={t("Redo")} title={t("Redo")} disabled={!history.canRedo} onClick={history.redo}>
            <Redo2 size={20} aria-hidden="true" />
          </button>
        </span>
      </div>
      {items.length ? (
        <div className="strip-out">
          {weight ? <Scales weight={weight} busy={item ? !results.outcome(item) : results.waiting > 0} /> : <p className="weight">{t("Optimising…")}</p>}
          <div className="strip-doors">
            <SendMenu
              like={{ name: item ? nameOf(item) : "sprite.svg", type: "image/svg+xml" }}
              make={() => ready.map(({ item: one, result }) => new File([result.output], nameOf(one), { type: "image/svg+xml" }))}
              className="icon-button"
              iconSize={19}
              iconOnly
              disabled={!ready.length}
            />
            {set ? null : (
              <button type="button" className="button small strip-copy" aria-label={t("Copy SVG")} title={t("Copy SVG")} onClick={() => void actions.copySvg()}>
                <Copy size={18} aria-hidden="true" />
                <span>Copy</span>
              </button>
            )}
            <button type="button" className="button small main" aria-label={set ? t("Download all as ZIP") : t("Download SVG")} onClick={() => void actions.saveSvg()}>
              <Download size={18} aria-hidden="true" />
              <span className="wide-only">{set ? t("Download all as ZIP") : t("Download SVG")}</span>
              <span className="narrow-only" translate="no">
                {set ? "ZIP" : "SVG"}
              </span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
