"use client";
import { ChevronDown, Copy, Download, Wand2 } from "lucide-react";
import { type CSSProperties, useId, useMemo } from "react";
import { plural, t } from "@/i18n";
import { copy, save, toast } from "@/kit";
import { TextField } from "@/components/parts/text-field";
import { amount, changeText, someNames } from "@/lib/format";
import { highlightXml } from "@/lib/svg/highlight";
import { bytesOf } from "@/lib/svg/optimize";
import { svgDataUri } from "@/lib/svg/raster";
import { checkSet, matchFile, type Trait, TRAITS } from "@/lib/svg/set";
import { describeFinding, TRAIT_NAMES } from "@/lib/svg/set-words";
import { forPage, hasLinks, type SpriteHome, symbolPicture, toSprite, usage } from "@/lib/svg/sprite";
import type { Ready } from "./actions";
import type { Looks } from "./bench";
import { Broken, brokenText } from "./broken";
import { CodeBlock } from "./code-block";
import { Divider } from "./divider";
import { Menu } from "./menu";
import { useKept } from "./use-kept";
import { useMeasured } from "./use-measured";
import { useSpriteCheck } from "./use-sprite-check";
import type { Results } from "./use-results";
import type { Desk } from "./use-work";

export type SpriteLook = { prefix: string; currentColor: boolean };
type Props = {
  desk: Desk;
  results: Results;
  ready: Ready[];
  /** Names of files that cannot be part of the sprite. */
  broken: readonly string[];
  looks: Looks;
  look: SpriteLook;
  onLook: (look: SpriteLook) => void;
};

const spriteFile = "sprite.svg";
const shownLength = 120_000;

/** The code of the sheet, and how a page uses it. */
function SpritePane({ ready, broken, waiting, look, onLook }: Pick<Props, "ready" | "broken" | "look" | "onLook"> & { waiting: boolean }) {
  const [tab, setTab] = useKept<"sheet" | "use">("sprite-tab", "sheet");
  const [chosen, setChosen] = useKept<string | null>("sprite-symbol", null);
  const [home, setHome] = useKept<SpriteHome>("sprite-home", "file");
  const id = useId();
  const sprite = useMemo(() => toSprite(ready.map(({ item, result }) => ({ name: item.name, svg: result.output })), look), [ready, look]);
  const sheet = home === "page" ? forPage(sprite) : sprite.svg;
  const symbol = sprite.symbols.find((one) => one.id === chosen) ?? sprite.symbols[0];
  const bad = useSpriteCheck(sprite, waiting);
  const alone = ready.reduce((sum, { result }) => sum + result.after.raw, 0);
  return (
    <section className="code" aria-label={t("Sprite")}>
      <div className="code-head">
        <fieldset className="choice">
          <legend className="unseen">Which part of the sprite to show</legend>
          <label>
            <input type="radio" name={`${id}-tab`} checked={tab === "sheet"} onChange={() => setTab("sheet")} />
            <span>Sprite</span>
          </label>
          <label>
            <input type="radio" name={`${id}-tab`} checked={tab === "use"} onChange={() => setTab("use")} />
            <span>In your page</span>
          </label>
        </fieldset>
        <p>{t("{sprite} bytes, as separate files {files}", { sprite: amount(bytesOf(sheet)), files: amount(alone) })}</p>
      </div>
      <div className="sprite">
        <div className="sprite-options">
          <label className="stack">
            <span>Prefix of every id</span>
            <TextField dir="ltr" translate="no" data-user-content="" spellCheck={false} value={look.prefix} placeholder="icon-" onValue={(prefix) => onLook({ ...look, prefix: prefix.replace(/[^\p{L}\p{N}_.:-]/gu, "") })} />
          </label>
          <label className="switch">
            <input type="checkbox" role="switch" checked={look.currentColor} onChange={(event) => onLook({ ...look, currentColor: event.currentTarget.checked })} />
            <span>Use currentColor</span>
          </label>
        </div>
        <fieldset className="choice">
          <legend className="unseen">Where the sprite lives</legend>
          <label>
            <input type="radio" name={`${id}-home`} checked={home === "file"} onChange={() => setHome("file")} />
            <span>As a file</span>
          </label>
          <label>
            <input type="radio" name={`${id}-home`} checked={home === "page"} onChange={() => setHome("page")} />
            <span>Inside the page</span>
          </label>
        </fieldset>
        {home === "file" && hasLinks(sprite) ? <p className="note">Some icons use gradients, clipping or filters. Chrome draws them from a separate file too. If another browser leaves them out, put the sprite inside the page.</p> : null}
        {look.currentColor && sprite.colourful.length ? (
          <p className="note">{plural(sprite.colourful.length, "{count} file has several colours and keeps them: {names}", "{count} files have several colours and keep them: {names}", { names: someNames(sprite.colourful) })}</p>
        ) : null}
        <Broken names={broken} />
        {sprite.skipped.length ? (
          <p className="note bad">
            {plural(sprite.skipped.length, "{count} file is left out because it does not say how large it is: {names}", "{count} files are left out because they do not say how large they are: {names}", { names: someNames(sprite.skipped) })}
          </p>
        ) : null}
        {!symbol ? (
          <p className="note">{waiting ? t("Optimising…") : t("There is nothing to download yet.")}</p>
        ) : tab === "sheet" ? (
          <>
            <pre className="output" dir="ltr" translate="no" data-user-content="" tabIndex={0} role="region" aria-label={t("Code of the sprite")}>
              <code dangerouslySetInnerHTML={{ __html: highlightXml(sheet.slice(0, shownLength)) }} />
            </pre>
            {sheet.length > shownLength ? <p className="output-more">{t("Shown are the first {count} characters. Copy and download take the whole file.", { count: amount(shownLength) })}</p> : null}
            <div className="row">
              <button type="button" className="button small" disabled={waiting} title={waiting ? t("Optimising…") : undefined} onClick={() => copy(sheet, t("Sprite copied"))}>
                <Copy size={16} aria-hidden="true" />
                Copy
              </button>
              <button type="button" data-once className="button small" disabled={waiting} title={waiting ? t("Optimising…") : undefined} onClick={() => save(new Blob([sheet], { type: "image/svg+xml" }), spriteFile)}>
                <Download size={16} aria-hidden="true" />
                Save the sprite
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="note">{home === "file" ? t("Put {file} next to your page and write this wherever an icon belongs.", { file: spriteFile }) : t("Paste the sprite once right after <body>, then write this wherever an icon belongs.")}</p>
            <CodeBlock code={usage(symbol, home, spriteFile)} wrap="words" label={t("Code for one icon")} copied={t("Markup copied")} />
            <ul className="symbols">
              {sprite.symbols.map((one) => (
                <li key={one.id}>
                  <button type="button" aria-pressed={one === symbol} title={one.id} onClick={() => setChosen(one.id)}>
                    <img src={svgDataUri(symbolPicture(sprite, one, { color: "#0b7a75" }))} alt="" />
                    <span data-user-content="" translate="no">
                      {one.id}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {symbol ? (
          <p className={bad?.length ? "note bad" : "note"} role="status">
            {bad === undefined
              ? waiting
                ? t("Optimising…")
                : t("Comparing pixels…")
              : bad.length
                ? plural(bad.length, "{count} symbol does not look like its file: {names}. Use that file by itself instead.", "{count} symbols do not look like their files: {names}. Use those files by themselves instead.", { names: someNames(bad) })
                : plural(sprite.symbols.length, "Pixel check: its symbol looks the same", "Pixel check: all {count} symbols look the same")}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** All files at once: do they belong together, and what do they weigh as one sprite? */
export function SetBench({ desk, results, ready, broken, looks, look, onLook }: Props) {
  const { items } = desk.work;
  const measured = useMeasured(items);
  const report = useMemo(() => checkSet(items.map(({ id, name, source }) => ({ id, name, svg: source })), measured), [items, measured]);
  const findings = report?.findings ?? [];
  // A few pictures of different sizes are no icon set, and nobody wants to hear so for each of them.
  const alike = report !== null && findings.filter(({ trait }) => trait === "box").length * 2 < items.length;
  const shown = alike ? findings : [];
  const odd = new Set(shown.map(({ id }) => id)).size;
  const traits = TRAITS.filter((trait) => shown.some((one) => one.trait === trait && one.fixable));
  const match = (wanted: readonly Trait[]) => {
    if (!report) return;
    try {
      desk.editAll((item) => {
        const mine = shown.filter((one) => one.id === item.id && one.fixable && wanted.includes(one.trait)).map(({ trait }) => trait);
        return mine.length ? matchFile(item.source, report.common, mine, measured.get(item.id)) : item.source;
      });
      toast.success(plural(new Set(shown.filter((one) => one.fixable && wanted.includes(one.trait)).map(({ id }) => id)).size, "{count} file brought into line", "{count} files brought into line"), { id: "edit", action: { label: t("Undo"), onClick: desk.history.undo } });
    } catch {
      toast.error(t("That edit could not be applied."));
    }
  };
  return (
    <div className="bench" style={{ "--share": `${looks.share * 100}%` } as CSSProperties}>
      <section className="board" aria-label={t("The set")} aria-busy={results.waiting > 0}>
        <div className="board-head family-check">
          <p role="status">
            {results.waiting
              ? plural(results.waiting, "{count} file left to optimise…", "{count} files left to optimise…")
              : !alike
                ? t("These files have little in common, so they are not compared as an icon set.")
                : odd
                  ? plural(odd, "{count} file stands out from the set.", "{count} files stand out from the set.")
                  : broken.length
                    ? brokenText(broken)
                    : t("Grid, line width, line ends, colours and optical size agree.")}
          </p>
          {traits.length ? (
            <div className="family-match">
              <button type="button" className="button small" onClick={() => match(traits)}>
                <Wand2 size={16} aria-hidden="true" />
                Make them match
              </button>
              {traits.length > 1 ? (
                <Menu label={t("Match only one thing")} button={<ChevronDown size={18} aria-hidden="true" />}>
                  <ul>
                    {traits.map((trait) => (
                      <li key={trait}>
                        <button type="button" onClick={() => match([trait])}>
                          <span>{t(TRAIT_NAMES[trait])}</span>
                          <small>{plural(shown.filter((one) => one.trait === trait && one.fixable).length, "{count} file", "{count} files")}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Menu>
              ) : null}
            </div>
          ) : null}
        </div>
        <ul className="family-grid" tabIndex={-1}>
          {items.map((item) => {
            const last = results.last(item);
            const failed = results.outcome(item)?.status === "error";
            const notes = shown.filter(({ id }) => id === item.id);
            return (
              <li key={item.id} data-odd={notes.length > 0 || undefined}>
                <button type="button" onClick={() => desk.show(item.id)}>
                  <span className="family-picture" data-ink={results.ink(item) ?? undefined}>{last ? <img src={svgDataUri(last.output)} alt="" loading="lazy" /> : null}</span>
                  <span className="family-title" data-user-content="" translate="no" title={item.name}>
                    {item.name.replace(/\.svg$/i, "")}
                  </span>
                  <span className="family-size" data-bad={failed || undefined}>
                    {failed ? t("The markup has an error") : last ? <bdi dir="ltr">{`${amount(last.after.raw)} (${changeText(last.before.raw, last.after.raw)})`}</bdi> : t("Optimising…")}
                  </span>
                  {notes.map((note) => (
                    <span key={note.trait} className="family-note">
                      {describeFinding(note)}
                    </span>
                  ))}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <Divider share={looks.share} onShare={(share) => looks.set({ share })} />
      <SpritePane ready={ready} broken={broken} waiting={results.waiting > 0} look={look} onLook={onLook} />
    </div>
  );
}
