"use client";
import { ClipboardPaste, CodeXml, Files, FolderOpen, ListChecks, PencilRuler, Share, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { type Command, isWriting, toast, useCommands, useIntake } from "@/kit";
import { sizeText, someNames } from "@/lib/format";
import { transformSvg } from "@/lib/svg/edit";
import type { Result } from "@/lib/svg/engine";
import { ACCEPT, MAX_BYTES, type Read, readFiles, takeWaiting } from "@/lib/svg/incoming";
import type { Step } from "@/lib/svg/optimize";
import { looksLikeSvg, normalizeInput } from "@/lib/svg/parse";
import { DEFAULT_SETTINGS } from "@/lib/svg/plugins";
import { SAMPLES } from "@/lib/svg/samples";
import { useLocale } from "@/use-locale";
import { actionsOf, type Ready } from "./actions";
import { Bench, type Looks, type Tab } from "./bench";
import type { Mode } from "./board";
import type { Backdrop } from "./canvas";
import { EditPanel, TURNS } from "./edit-panel";
import { ExportPanel, type Kind, KINDS } from "./export-panel";
import { FilesPanel, useSamples } from "./files-panel";
import type { First } from "./first";
import { PasteDialog } from "./paste-dialog";
import { SetBench, type SpriteLook } from "./set-bench";
import { StepsPanel } from "./steps-panel";
import { Strip } from "./strip";
import { useResults } from "./use-results";
import { stopsKey, useStops } from "./use-stops";
import { useStored } from "./use-stored";
import { useWide } from "./use-wide";
import { PASTED, useWork } from "./use-work";
import "./tool.css";

type Panel = "steps" | "edit" | "files" | "export" | "code";
const PANELS: { id: Panel; label: string; icon: typeof Files; key?: string }[] = [
  { id: "code", label: "Code", icon: CodeXml },
  { id: "steps", label: "Steps", icon: ListChecks, key: "s" },
  { id: "edit", label: "Edit", icon: PencilRuler, key: "e" },
  { id: "files", label: "Files", icon: Files, key: "f" },
  { id: "export", label: "Export", icon: Share, key: "x" },
];

/** Names the files that stay outside, and why. */
function tell({ tooLarge, notSvg, failed }: Read): void {
  const limit = sizeText(MAX_BYTES);
  if (tooLarge.length) toast.error(plural(tooLarge.length, "{count} file skipped: larger than {limit}", "{count} files skipped: larger than {limit}", { limit }), { description: someNames(tooLarge) });
  if (notSvg.length) toast.error(plural(notSvg.length, "{count} file skipped: no SVG markup found", "{count} files skipped: no SVG markup found"), { description: someNames(notSvg) });
  if (failed.length) toast.error(t("Those files could not be read."), { description: someNames(failed) });
}

const none: string[] = [];

/** Steps of several files, added up. */
function together(ready: readonly Ready[]): Step[] {
  const sums = new Map<string, number>();
  for (const { result } of ready) for (const { id, saved } of result.steps) sums.set(id, (sums.get(id) ?? 0) + saved);
  return [...sums].map(([id, saved]) => ({ id, saved }));
}

function useLooks(): Looks {
  const [mode, setMode] = useState<Mode>("points");
  const [backdrop, setBackdrop] = useState<Backdrop>("grid");
  const [tab, setTab] = useState<Tab>("result");
  const [share, setShare] = useStored("share", "0.6");
  return {
    mode,
    backdrop,
    tab,
    share: Math.min(0.8, Math.max(0.25, Number(share) || 0.6)),
    set: (looks) => {
      if (looks.mode) setMode(looks.mode);
      if (looks.backdrop) setBackdrop(looks.backdrop);
      if (looks.tab) setTab(looks.tab);
      if (looks.share) setShare(String(looks.share));
    },
  };
}

export function Tool({ first }: { first: First }) {
  useLocale();
  const opening = useMemo<Result>(() => ({ ...first.result, settings: DEFAULT_SETTINGS }), [first]);
  const desk = useWork({ name: first.name, source: first.result.source });
  const { work, item, add } = desk;
  const { items, settings } = work;
  const results = useResults(work, opening);
  const looks = useLooks();
  // The code stands beside the drawing when there is room. On smaller screens it is one of the drawers.
  const [roomy, beside, medium] = [useWide(1280), useWide(1180), useWide(900)];
  const [chosen, setChosen] = useState<Panel | null | "start">("start");
  const start = roomy ? "steps" : medium && !beside ? "code" : null;
  const panel = chosen === "start" ? start : chosen === "code" && beside ? null : chosen;
  const [kind, setKind] = useState<Kind>("image");
  const [spriteLook, setSpriteLook] = useState<SpriteLook>({ prefix: "", currentColor: true });
  const [engaged, setEngaged] = useState(false);
  const paste = useRef<HTMLDialogElement>(null);
  const loadSamples = useSamples(desk);

  // What there is to show. A file that is just being worked on appears as it was a moment ago, and nothing leaves the page until it is done.
  const ready = useMemo(
    () =>
      items.flatMap((one): Ready[] => {
        const last = results.last(one);
        return last && results.outcome(one)?.status !== "error" ? [{ item: one, result: last }] : [];
      }),
    [items, results],
  );
  const broken = useMemo(() => items.filter((one) => results.outcome(one)?.status === "error").map(({ name }) => name), [items, results]);
  const mine = useMemo(() => (item ? ready.filter((one) => one.item === item) : ready), [ready, item]);
  const last = item ? results.last(item) : null;
  const shown = item ? (last ? [{ item, result: last }] : []) : ready;
  const weight = shown.length ? { before: shown.reduce((sum, { result }) => sum + result.before.raw, 0), after: shown.reduce((sum, { result }) => sum + result.after.raw, 0) } : null;
  const outcome = item ? results.outcome(item) : undefined;
  const waiting = item ? !outcome : results.waiting > 0;
  const known = useMemo(() => ({ source: first.result.source, key: stopsKey(DEFAULT_SETTINGS), bytes: first.bytes }), [first]);
  const stops = useStops(item && outcome?.status === "ok" ? item.source : null, settings, engaged || !desk.sample, known);

  const reason = !items.length ? t("There is nothing to download yet.") : waiting ? t("Optimising…") : t("Fix the markup in the code view first. Exports are made from the optimised result.");
  const openCode = () => {
    if (!beside) setChosen("code");
  };
  const actions = actionsOf(desk, results, () => {
    looks.set({ tab: "source" });
    openCode();
  });
  const { pick, field } = useIntake({
    accept: ACCEPT,
    multiple: true,
    dropText: t("Drop to add your SVG files"),
    onFiles: (files) =>
      void readFiles(files).then((read) => {
        tell(read);
        add(read.files);
      }),
  });
  const pasted = (text: string) => add([{ name: PASTED, text }]);
  useEffect(() => {
    const take = (event: ClipboardEvent) => {
      if (event.defaultPrevented || event.clipboardData?.files.length || isWriting(event.target)) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!text.trim()) return;
      event.preventDefault();
      if (looksLikeSvg(text)) add([{ name: PASTED, text: normalizeInput(text) }]);
      else toast.error(t("That does not look like SVG markup."), { id: "paste" });
    };
    window.addEventListener("paste", take);
    return () => window.removeEventListener("paste", take);
  }, [add]);
  // What the home page sends along, or the samples that a link asks for.
  const samples = useRef(loadSamples);
  useEffect(() => {
    samples.current = loadSamples;
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      const waiting = takeWaiting();
      if (waiting) {
        if (waiting.read) tell(waiting.read);
        add(waiting.files, waiting.settings);
      }
      if (new URLSearchParams(location.search).has("sample")) {
        history.replaceState(history.state, "", location.pathname);
        void samples.current(SAMPLES);
      }
    });
    return () => clearTimeout(timer);
  }, [add]);

  const next = (by: number) => {
    const at = items.findIndex(({ id }) => id === work.active);
    desk.show(items[(at + by + items.length) % items.length].id);
  };
  const commands: Command[] = [
    { id: "open", group: "Files", title: t("Open SVG files"), keys: "mod+o", run: pick },
    { id: "paste", group: "Files", title: t("Paste SVG markup"), also: "clipboard", run: () => paste.current?.showModal() },
    { id: "save", group: "Files", title: item ? t("Download SVG") : t("Download all as ZIP"), keys: "mod+s", when: items.length > 0, run: () => void actions.saveSvg() },
    { id: "save-all", group: "Files", title: t("Download all as ZIP"), when: item !== null && items.length > 1, run: () => void actions.saveAll() },
    { id: "copy", group: "Files", title: t("Copy SVG"), keys: "mod+shift+c", when: item !== null, run: () => void actions.copySvg() },
    { id: "next", group: "Files", title: t("Next file"), keys: "n", when: items.length > 1, run: () => next(1) },
    { id: "previous", group: "Files", title: t("Previous file"), keys: "shift+n", when: items.length > 1, run: () => next(-1) },
    { id: "all", group: "Files", title: t("All files as a set"), keys: "a", when: item !== null && items.length > 1, run: () => desk.show(null) },
    { id: "undo", group: "Edit", title: t("Undo"), keys: "mod+z", when: desk.history.canUndo, run: desk.history.undo },
    { id: "redo", group: "Edit", title: t("Redo"), keys: ["mod+shift+z", "mod+y"], when: desk.history.canRedo, run: desk.history.redo },
    { id: "code", group: "Edit", title: looks.tab === "source" ? t("Show the result") : t("Edit the source"), keys: "u", when: item !== null, run: () => (looks.set({ tab: looks.tab === "source" ? "result" : "source" }), openCode()) },
    ...TURNS.map(({ id, label }) => ({ id: `turn-${id}`, group: "Edit", title: t(label), when: outcome?.status === "ok", run: () => item && desk.edit(transformSvg(item.source, id)) })),
    ...PANELS.filter(({ id }) => id !== "code").map(({ id, label, key }) => ({ id: `panel-${id}`, group: "Drawers", title: t(label), keys: key, run: () => setChosen(panel === id ? null : id) })),
    ...KINDS.map(({ id, label }) => ({ id: `export-${id}`, title: t("Export: {format}", { format: t(label) }), when: items.length > 0, run: () => (setKind(id), setChosen("export")) })),
    ...SAMPLES.map((sample) => ({ id: `sample-${sample.id}`, title: t("Sample: {name}", { name: t(sample.label) }), run: () => void loadSamples([sample]) })),
  ];
  useCommands(commands);

  return (
    <div className="tool" data-panel={panel ?? undefined} data-start={chosen === "start" || undefined} onPointerDownCapture={() => setEngaged(true)} onKeyDownCapture={() => setEngaged(true)}>
      {field}
      <h1 className="unseen">SVG optimiser</h1>
      <Strip desk={desk} results={results} weight={weight} idle={mine.length ? undefined : reason} actions={actions} onOpen={pick} />
      <nav className="rail" aria-label={t("Drawers")}>
        {PANELS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" data-once className={`rail-${id}`} aria-expanded={panel === id} aria-controls={id === "code" ? undefined : "drawer"} onClick={() => setChosen(panel === id ? null : id)}>
            <Icon size={21} aria-hidden="true" />
            <span>{t(label)}</span>
          </button>
        ))}
      </nav>
      {panel && panel !== "code" ? (
        // A drawer of its own for each of them, so that none opens scrolled to where another one was left.
        <section key={panel} className="drawer" id="drawer" aria-label={t(PANELS.find(({ id }) => id === panel)?.label ?? "")}>
          <button type="button" className="icon-button drawer-close" aria-label={t("Close")} title={t("Close")} onClick={() => setChosen(null)}>
            <X size={19} aria-hidden="true" />
          </button>
          {panel === "steps" ? (
            <StepsPanel key={item ? "one" : "all"} desk={desk} steps={item ? (last?.steps ?? []) : together(ready)} left={(item && last?.left) || []} finer={(item && last?.finer) || 0} open={items.length > 0} of={item ? item.id : `all ${items.length}`} weight={weight?.after ?? 0} sources={mine.map(({ item: one }) => one.source)} waiting={waiting} />
          ) : panel === "edit" ? (
            item ? (
              <EditPanel key={item.id} desk={desk} item={item} />
            ) : (
              <>
                <div className="panel-head">
                  <h2>Edit</h2>
                </div>
                <p className="note">{items.length ? t("Choose one file to change its colours, its viewBox or its lines. The set itself is brought into line above the icons.") : t("Open a file to edit it.")}</p>
              </>
            )
          ) : panel === "files" ? (
            <FilesPanel desk={desk} results={results} onOpen={pick} onPaste={() => paste.current?.showModal()} />
          ) : (
            <ExportPanel
              files={mine}
              waiting={waiting}
              broken={item ? none : broken}
              kind={kind}
              onKind={setKind}
              set={!item}
              reason={reason}
            />
          )}
        </section>
      ) : null}
      {item ? (
        <Bench key={item.id} desk={desk} item={item} outcome={outcome} last={last} doing={results.doing(item)} stops={stops} looks={looks} onCode={openCode} />
      ) : items.length ? (
        <SetBench desk={desk} results={results} ready={ready} broken={broken} looks={looks} look={spriteLook} onLook={setSpriteLook} />
      ) : (
        <div className="empty">
          <h2>Nothing on the bench</h2>
          <p>
            <span className="by-mouse">Drop SVG files or whole folders anywhere on this page.</span>
            <span className="by-finger">Choose SVG files from your device, or start with a sample.</span>
          </p>
          <div className="row">
            <button type="button" className="button main" onClick={pick}>
              <FolderOpen size={19} aria-hidden="true" />
              Choose SVG files
            </button>
            <button type="button" className="button" onClick={() => paste.current?.showModal()}>
              <ClipboardPaste size={19} aria-hidden="true" />
              Paste SVG markup
            </button>
          </div>
          <ul className="samples">
            {SAMPLES.map((sample) => (
              <li key={sample.id}>
                <button type="button" onClick={() => void loadSamples([sample])}>
                  <b>{t(sample.label)}</b>
                  <span>{t(sample.hint)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <PasteDialog dialog={paste} onText={pasted} />
    </div>
  );
}
