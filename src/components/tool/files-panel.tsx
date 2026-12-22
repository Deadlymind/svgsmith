"use client";
import { ClipboardPaste, FolderOpen, Layers, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { amount, changeText, sizeText } from "@/lib/format";
import { MAX_BYTES } from "@/lib/svg/incoming";
import { svgDataUri } from "@/lib/svg/raster";
import { loadSample, type Sample, SAMPLES } from "@/lib/svg/samples";
import type { Results } from "./use-results";
import type { Desk, Item } from "./use-work";

type Props = { desk: Desk; results: Results; onOpen: () => void; onPaste: () => void };

/** Names of samples are said in the language of the page, their files keep theirs. */
export function useSamples(desk: Desk): (samples: readonly Sample[]) => Promise<void> {
  const [busy, setBusy] = useState(false);
  return async (samples) => {
    if (busy) return;
    setBusy(true);
    try {
      desk.add((await Promise.all(samples.map(loadSample))).flat());
    } catch {
      toast.error(t(samples.length > 1 ? "The samples could not be loaded." : "The sample could not be loaded."));
    } finally {
      setBusy(false);
    }
  };
}

function Entry({ item, desk, results }: { item: Item; desk: Desk; results: Results }) {
  const outcome = results.outcome(item);
  const last = results.last(item);
  const verdict = results.verdict(item);
  const failed = outcome?.status === "error";
  return (
    <li>
      <button type="button" className="file" aria-current={desk.work.active === item.id || undefined} onClick={() => desk.show(item.id)}>
        <span className="file-picture checks">{last ? <img src={svgDataUri(last.output)} alt="" loading="lazy" /> : null}</span>
        <span className="file-name" data-user-content="" translate="no" title={item.name}>
          {item.name}
        </span>
        <span className="file-facts">
          {failed ? (
            <>
              <TriangleAlert size={14} aria-hidden="true" /> {t("The markup has an error")}
            </>
          ) : outcome ? (
            <>
              <span dir="ltr">{`${amount(outcome.before.raw)} → ${amount(outcome.after.raw)}`}</span> <b dir="ltr">{changeText(outcome.before.raw, outcome.after.raw)}</b>
              {verdict === "different" ? (
                <em>
                  <TriangleAlert size={14} aria-hidden="true" /> {t("Looks different")}
                </em>
              ) : null}
            </>
          ) : (
            t("Optimising…")
          )}
        </span>
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={t("Remove {file}", { file: item.name })}
        title={t("Remove {file}", { file: item.name })}
        onClick={(event) => {
          // The keyboard goes on with the neighbour, since this button is about to go.
          const row = event.currentTarget.parentElement;
          (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>("button:last-child")?.focus();
          desk.remove(item.id);
          toast(t("{file} removed", { file: item.name }), { id: "removed", action: { label: t("Undo"), onClick: desk.history.undo } });
        }}
      >
        <X size={17} aria-hidden="true" />
      </button>
    </li>
  );
}

export function FilesPanel({ desk, results, onOpen, onPaste }: Props) {
  const { items, active } = desk.work;
  const load = useSamples(desk);
  const { savedAt, refused, pending } = desk.draft;
  // Stepping from file to file keeps the entry of the current one in sight. On opening, the head of the drawer stays when the entry begins below it.
  const list = useRef<HTMLUListElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    const drawer = list.current?.closest(".drawer");
    const entry = list.current?.querySelector("[aria-current]")?.getBoundingClientRect();
    if (drawer && entry) {
      const { top, bottom, height } = drawer.getBoundingClientRect();
      if (opened.current ? entry.top < top || entry.bottom > bottom : entry.top > bottom) drawer.scrollTop += entry.top - top - (height - entry.height) / 2;
    }
    opened.current = true;
  }, [active]);
  return (
    <>
      <div className="panel-head">
        <h2>Files</h2>
      </div>
      <div className="row">
        <button type="button" className="button small" onClick={onOpen}>
          <FolderOpen size={17} aria-hidden="true" />
          Choose SVG files
        </button>
        <button type="button" className="button small" onClick={onPaste}>
          <ClipboardPaste size={17} aria-hidden="true" />
          Paste SVG markup
        </button>
      </div>
      <p className="note">
        <span className="by-mouse">{t("Drop files or whole folders anywhere on the page, up to {limit} each.", { limit: sizeText(MAX_BYTES) })}</span>
        <span className="by-finger">{t("Up to {limit} for each file.", { limit: sizeText(MAX_BYTES) })}</span>
      </p>
      {items.length ? (
        <ul ref={list} className="files">
          {items.length > 1 ? (
            <li>
              <button type="button" className="file" aria-current={active === null || undefined} onClick={() => desk.show(null)}>
                <span className="file-picture">
                  <Layers size={22} aria-hidden="true" />
                </span>
                <span className="file-name">{t("All files as a set")}</span>
                <span className="file-facts">{plural(items.length, "{count} file, one sprite", "{count} files, one sprite")}</span>
              </button>
            </li>
          ) : null}
          {items.map((item) => (
            <Entry key={item.id} item={item} desk={desk} results={results} />
          ))}
        </ul>
      ) : null}
      {items.length > 1 ? (
        <button
          type="button"
          className="button small"
          onClick={() => {
            desk.clear();
            toast(plural(items.length, "{count} file removed", "{count} files removed"), { id: "removed", action: { label: t("Undo"), onClick: desk.history.undo } });
          }}
        >
          Remove all
        </button>
      ) : null}
      <section className="field">
        <h3>Samples</h3>
        <ul className="samples">
          {SAMPLES.map((sample) => (
            <li key={sample.id}>
              <button type="button" onClick={() => void load([sample])}>
                <b>{t(sample.label)}</b>
                <span>{t(sample.hint)}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="button small" onClick={() => void load(SAMPLES)}>
          Load all samples
        </button>
      </section>
      <p className="note" role="status">
        {refused
          ? t("This browser does not keep anything, so your files are gone when you close the page.")
          : desk.sample || !items.length
            ? t("What you open here stays on this device, also when you come back later.")
            : savedAt && !pending
              ? t("Your files are kept in this browser until you remove them.")
              : t("Keeping your files in this browser…")}
      </p>
    </>
  );
}
