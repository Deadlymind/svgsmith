"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CircleAlert, CircleCheck, Code2, Copy, Download, FileArchive, Images, Loader2, Plus, ShieldCheck, Sparkles, Trash2, TriangleAlert, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatBytes, formatPercent, percentSaved } from "@/lib/format";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Diagnostic, Notice } from "./messages";
import { takePending } from "@/lib/pending";
import { baseName, buildZip, copyText, downloadBlob, downloadText, uniqueNames } from "@/lib/svg/download";
import { ensureXmlns, looksLikeSvg, parseSvg, readDimensions } from "@/lib/svg/parse";
import { loadSample, loadSamples, SAMPLES, type Sample } from "@/lib/svg/samples";
import { localizedReport, savingsSummaries } from "@/lib/svg/summary";
import { reportTotal } from "@/lib/svg/sanitize";
import { cn } from "@/lib/utils";
import { CodeView } from "./code-view";
import { CompareView } from "./compare-view";
import { ACCEPT, Dropzone, readFiles } from "./dropzone";
import { EditPanel } from "./edit-panel";
import { ExportPanel } from "./export-panel";
import { FileList } from "./file-list";
import { OptimizePanel } from "./optimize-panel";
import { useSettings } from "./use-settings";
import { MAX_SVG_BYTES, useWorkspace } from "./use-workspace";

let pastedCount = 0;

function isEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

function Stat({ label, raw, gzip, emphasis }: { label: string; raw: number; gzip: number; emphasis?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">{label}</div>
      <div className={cn("tabular text-lg leading-tight font-semibold", emphasis && "text-brand")}>{formatBytes(raw)}</div>
      <div className="tabular text-xs text-muted-foreground"><span translate="no">{t("{size} gzipped", { size: formatBytes(gzip) })}</span></div>
    </div>
  );
}

export function Workspace() {
  useLocale();
  const [settings, setSettings] = useSettings();
  const { files, active, outcomes, lastGood, diffs, busy, addSvgs, setActiveId, setSource, commit, undo, redo, remove, clear } = useWorkspace(settings);
  const [dragging, setDragging] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [tab, setTab] = useState("compare");
  const [panel, setPanel] = useState("optimize");
  const inputRef = useRef<HTMLInputElement>(null);
  const searchParams = useSearchParams();
  const wantsSamples = searchParams.get("sample") !== null;

  const add = useCallback(
    (items: { name: string; text: string }[]) => {
      const result = addSvgs(items);
      if (result.rejected.length > 0) {
        toast.error(<Notice text={() => plural(result.rejected.length, "{count} file skipped: no SVG markup found", "{count} files skipped: no SVG markup found")} />, {
          description: <bdi translate="no">{result.rejected.slice(0, 3).join(", ") + (result.rejected.length > 3 ? "…" : "")}</bdi>,
        });
      }
      if (result.tooLarge.length > 0) {
        toast.error(<Notice text={() => plural(result.tooLarge.length, "{count} file skipped: larger than {limit}", "{count} files skipped: larger than {limit}", { limit: formatBytes(MAX_SVG_BYTES) })} />, {
          description: <bdi translate="no">{result.tooLarge.slice(0, 3).join(", ") + (result.tooLarge.length > 3 ? "…" : "")}</bdi>,
        });
      }
      return result;
    },
    [addSvgs],
  );

  const addFiles = useCallback(
    async (list: File[]) => {
      const big = list.filter((f) => f.size > MAX_SVG_BYTES);
      const readable = list.filter((f) => f.size <= MAX_SVG_BYTES);
      try {
        const items = await readFiles(readable);
        add([...items, ...big.map((f) => ({ name: f.name, text: "x".repeat(MAX_SVG_BYTES + 1) }))]);
      } catch {
        toast.error("Those files could not be read.");
      }
    },
    [add],
  );

  const addMarkup = useCallback(
    (markup: string) => {
      if (!looksLikeSvg(markup)) {
        toast.error("That does not look like SVG markup.", { description: "It should contain an <svg> element." });
        return;
      }
      pastedCount += 1;
      add([{ name: `pasted-${pastedCount}.svg`, text: markup }]);
    },
    [add],
  );

  const addSample = useCallback(
    async (sample: Sample) => {
      try {
        add([await loadSample(sample)]);
      } catch {
        toast.error("The sample could not be loaded.");
      }
    },
    [add],
  );

  const addAllSamples = useCallback(async () => {
    try {
      add(await loadSamples());
    } catch {
      toast.error("The samples could not be loaded.");
    }
  }, [add]);

  // Files handed over from the landing page, or the samples when the URL asks for them.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const pending = takePending();
    if (pending.length > 0) add(pending);
    else if (wantsSamples) {
      void addAllSamples();
      const url = new URL(window.location.href);
      url.searchParams.delete("sample");
      window.history.replaceState(window.history.state, "", url);
    }
  }, [add, addAllSamples, wantsSamples]);

  // Paste anywhere on the page: copied files, or markup as text.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (isEditable(event.target)) return;
      const data = event.clipboardData;
      if (!data) return;
      const pastedFiles = Array.from(data.files);
      if (pastedFiles.length > 0) {
        event.preventDefault();
        void addFiles(pastedFiles);
        return;
      }
      const text = data.getData("text/plain");
      if (text.trim() !== "") {
        event.preventDefault();
        addMarkup(text);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles, addMarkup]);

  // Drop anywhere on the page.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setDragging(true);
    };
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onOver = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const onDrop = (event: DragEvent) => {
      depth = 0;
      setDragging(false);
      // The dropzone handles its own drops and marks them as handled.
      if (event.defaultPrevented || !hasFiles(event)) return;
      event.preventDefault();
      const dropped = Array.from(event.dataTransfer?.files ?? []);
      if (dropped.length > 0) void addFiles(dropped);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [addFiles]);

  const outcome = active ? outcomes[active.id] : undefined;
  const good = active ? lastGood[active.id] : undefined;
  // Leave open export controls mounted, but never save a previous language's sample.
  const updatingSample = Boolean(active?.bundled && good && good.source !== active.source);
  const fresh = Boolean(active && outcome && outcome.source === active.source && outcome.settings === settings);
  const diffEntry = active ? diffs[active.id] : undefined;
  const diffReady = Boolean(good && diffEntry && diffEntry.source === good.source && diffEntry.output === good.output);
  const diff = diffReady ? diffEntry!.diff : null;
  const error = outcome && outcome.status === "error" ? outcome : null;

  /** Size of the optimised image, which can differ from the original when width and height are removed. */
  const outputSize = useMemo(() => {
    if (!good) return null;
    const parsed = parseSvg(ensureXmlns(good.output));
    if (!parsed.ok) return { width: good.dimensions.width, height: good.dimensions.height };
    const dims = readDimensions(parsed.root);
    return { width: dims.width, height: dims.height };
  }, [good]);

  const totals = useMemo(() => {
    let before = 0;
    let after = 0;
    let done = 0;
    let failed = 0;
    for (const file of files) {
      const result = outcomes[file.id];
      if (!result) continue;
      if (result.status === "ok") {
        before += result.before.raw;
        after += result.after.raw;
        done += 1;
      } else failed += 1;
    }
    return { before, after, done, failed };
  }, [files, outcomes]);

  const downloadZip = async () => {
    setZipping(true);
    try {
      const ready = files.flatMap((file) => {
        const result = outcomes[file.id];
        // Also made with the settings in use now: right after a change the ZIP mixed old and new results.
        return result && result.status === "ok" && result.source === file.source && result.settings === settings ? [{ file, result }] : [];
      });
      // A file still being optimised would be left out of the ZIP while the toast counted it.
      const pending = files.some((file) => {
        const result = outcomes[file.id];
        return !result || result.source !== file.source || result.settings !== settings;
      });
      if (pending) {
        toast.info("Still optimising. Try again in a moment.");
        return;
      }
      if (ready.length === 0) {
        toast.error("There is nothing to download yet.");
        return;
      }
      const names = uniqueNames(ready.map(({ file }) => `${baseName(file.name)}.svg`));
      const skipped = files.filter((file) => !ready.some((r) => r.file.id === file.id));
      const summaries = savingsSummaries(ready.map(({ file, result }, index) => {
        const check = diffs[file.id];
        const verdict = check && check.output === result.output && check.diff ? (check.diff.verdict === "different" ? "no" : "yes") : "not checked";
        return { name: names[index], result, verdict };
      }), skipped.map((file) => file.name), totals);
      const blob = await buildZip([...ready.map(({ result }, index) => ({ name: names[index], data: result.output })), ...summaries]);
      downloadBlob(blob, "svgsmith-optimised.zip");
      toast.success(<Notice text={() => plural(ready.length, "{count} file zipped: {before} → {after}", "{count} files zipped: {before} → {after}", {
        before: formatBytes(totals.before), after: formatBytes(totals.after),
      })} />, {
        description: <Notice text={() => t("{percent} overall. A savings summary is inside the ZIP.", { percent: formatPercent(percentSaved(totals.before, totals.after)) })} />,
      });
    } catch {
      toast.error("The ZIP could not be created.");
    } finally {
      setZipping(false);
    }
  };

  const removeFile = (id: string) => {
    if (active && active.id === id) {
      const index = files.findIndex((f) => f.id === id);
      const neighbour = files[index + 1] ?? files[index - 1];
      setActiveId(neighbour ? neighbour.id : null);
    }
    remove(id);
  };

  const dropOverlay = dragging && (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <div className="rounded-2xl border-2 border-dashed border-brand bg-brand-soft px-10 py-8 text-center">
        <Upload className="mx-auto size-8 text-brand" aria-hidden="true" />
        <div className="mt-3 text-lg font-semibold">Drop to add your SVG files</div>
      </div>
    </div>
  );

  if (!active) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        {dropOverlay}
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Optimise, inspect and convert SVG</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Add one file or a batch. Everything happens in this tab: nothing is uploaded, and scripts inside an SVG never run here.
        </p>
        <Dropzone className="mt-8" onFiles={(list) => void addFiles(list)} onMarkup={addMarkup} onSample={(sample) => void addSample(sample)} onAllSamples={() => void addAllSamples()} />
        <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0 text-brand" aria-hidden="true" />
          Files are read by your browser and stay on your device. Close the tab and they are gone.
        </p>
      </div>
    );
  }

  const removedCount = good ? reportTotal(good.removed) : 0;
  const saved = good ? percentSaved(good.before.raw, good.after.raw) : 0;

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
      {dropOverlay}
      <h1 className="sr-only">SVG optimiser</h1>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const list = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (list.length > 0) void addFiles(list);
        }}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)_380px]">
        {/* Files ------------------------------------------------------------------------- */}
        <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)]" aria-label="Files">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" className="flex-1 bg-brand text-brand-foreground hover:bg-brand/90" onClick={() => inputRef.current?.click()}>
              <Plus /> Add SVGs
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" aria-label="Load a sample">
                  <Images /> Samples
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>Bundled samples</DropdownMenuLabel>
                {SAMPLES.map((sample) => (
                  <DropdownMenuItem key={sample.name} onSelect={() => void addSample(sample)} className="flex-col items-start gap-0">
                    <span className="font-medium">{sample.label}</span>
                    <span className="text-xs text-muted-foreground">{sample.hint}</span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void addAllSamples()}>Load all four</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <FileList
            files={files}
            activeId={active.id}
            outcomes={outcomes}
            diffs={diffs}
            onSelect={setActiveId}
            onRemove={removeFile}
            className="max-h-44 min-h-0 overflow-y-auto lg:max-h-none lg:flex-1"
          />
          <div className="rounded-xl border bg-card p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase" translate="no">{plural(files.length, "{count} file", "{count} files")}</span>
              {busy && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="Optimising" />}
            </div>
            <div dir="ltr" className="tabular mt-1 text-sm font-medium">
              {formatBytes(totals.before)} → {formatBytes(totals.after)}{" "}
              <span className={totals.after <= totals.before ? "text-brand" : "text-ember"}>{formatPercent(percentSaved(totals.before, totals.after))}</span>
            </div>
            {totals.failed > 0 && <div className="mt-0.5 text-xs text-destructive" translate="no">{plural(totals.failed, "{count} file could not be optimised", "{count} files could not be optimised")}</div>}
            <Button variant="outline" size="sm" className="mt-2.5 w-full" onClick={downloadZip} disabled={zipping || totals.done === 0}>
              {zipping ? <Loader2 className="animate-spin" /> : <FileArchive />} Download all as ZIP
            </Button>
            <Button variant="ghost" size="sm" className="mt-1 w-full text-muted-foreground" onClick={clear}>
              <Trash2 /> Remove all
            </Button>
          </div>
        </aside>

        {/* Result ------------------------------------------------------------------------ */}
        <section className="flex min-w-0 flex-col gap-3" aria-label={t("Result for {file}", { file: active.name })}>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border bg-card px-4 py-3">
            {good ? (
              <>
                <Stat label="Original" raw={good.before.raw} gzip={good.before.gzip} />
                <Stat label="Optimised" raw={good.after.raw} gzip={good.after.gzip} emphasis />
                <div>
                  <div className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">Saved</div>
                  <div dir="ltr" className={cn("tabular text-lg leading-tight font-semibold", saved >= 0 ? "text-brand" : "text-ember")}>{formatPercent(saved)}</div>
                  <div className="tabular text-xs text-muted-foreground"><span translate="no">{t("{size} gzipped", { size: formatPercent(percentSaved(good.before.gzip, good.after.gzip)) })}</span></div>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                {error ? <CircleAlert className="size-4 text-destructive" aria-hidden="true" /> : <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {error ? "This file is not valid SVG yet. Open the code view to fix it." : "Optimising…"}
              </div>
            )}
            <div className="ms-auto flex flex-wrap items-center gap-1.5">
              {!fresh && good && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Updating" />}
              <Button
                variant="outline"
                size="sm"
                disabled={!good || updatingSample}
                onClick={async () => {
                  if (good && (await copyText(good.output))) toast.success("Optimised SVG copied");
                  else toast.error("Your browser blocked the clipboard.");
                }}
              >
                <Copy /> Copy SVG
              </Button>
              <Button size="sm" disabled={!good || updatingSample} onClick={() => good && downloadText(good.output, `${baseName(active.name)}.min.svg`, "application/octet-stream")}>
                <Download /> Download SVG
              </Button>
            </div>
          </div>

          {good && (
            <div className="flex flex-wrap gap-2 text-xs" aria-live="polite">
              {error && (
                <span className="flex items-center gap-1.5 rounded-full border border-destructive/40 bg-destructive/10 px-2.5 py-1 font-medium">
                  <CircleAlert className="size-3.5 text-destructive" aria-hidden="true" /> The markup has an error. Showing the last valid version.
                </span>
              )}
              {diff === null ? (
                <span className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-muted-foreground">
                  {diffReady ? (
                    "Pixel check unavailable: the browser could not render this file"
                  ) : (
                    <>
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Comparing pixels…
                    </>
                  )}
                </span>
              ) : diff.verdict === "different" ? (
                <span className="flex items-center gap-1.5 rounded-full border border-ember/50 bg-ember-soft px-2.5 py-1 font-medium">
                  <TriangleAlert className="size-3.5 text-ember" aria-hidden="true" />
                  {diff.ratioChanged ? "The proportions changed." : <span translate="no">{t("Looks different: {percent}% of pixels changed.", { percent: (diff.changed * 100).toFixed(diff.changed < 0.1 ? 1 : 0) })}</span>} Check the comparison.
                </span>
              ) : (
                <span className="flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft/60 px-2.5 py-1 font-medium">
                  <CircleCheck className="size-3.5 text-brand" aria-hidden="true" />
                  {diff.maxDelta <= 2 ? "Pixel check: identical to the original" : diff.verdict === "same" ? "Pixel check: looks the same as the original" : <span translate="no">{t("Pixel check: only edge pixels differ ({percent}%)", { percent: (diff.changed * 100).toFixed(2) })}</span>}
                </span>
              )}
              {removedCount > 0 && (
                <span className="flex items-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft/60 px-2.5 py-1 font-medium">
                  <ShieldCheck className="size-3.5 text-brand" aria-hidden="true" /> <span translate="no">{t("Stripped {items}", { items: localizedReport(good.removed) })}</span>
                </span>
              )}
              {!settings.sanitize && (
                <span className="flex items-center gap-1.5 rounded-full border border-ember/50 bg-ember-soft px-2.5 py-1 font-medium">
                  <TriangleAlert className="size-3.5 text-ember" aria-hidden="true" /> Script stripping is off: the output keeps any scripts and external references
                </span>
              )}
            </div>
          )}

          <Tabs value={tab} onValueChange={setTab} className="min-w-0 gap-3">
            <TabsList>
              <TabsTrigger value="compare">
                <Sparkles /> Compare
              </TabsTrigger>
              <TabsTrigger value="code">
                <Code2 /> Code
              </TabsTrigger>
            </TabsList>
            <TabsContent value="compare" className="min-w-0">
              {good ? (
                <CompareView key={active.id} before={good.source} after={good.output} width={good.dimensions.width} height={good.dimensions.height} diff={diff} className="h-[min(68dvh,720px)] min-h-[360px]" />
              ) : (
                <div className="flex h-72 items-center justify-center rounded-lg border border-dashed px-6 text-center text-sm text-muted-foreground">
                  {error ? (
                    <div><Diagnostic error={error} compact /></div>
                  ) : (
                    "Rendering…"
                  )}
                </div>
              )}
            </TabsContent>
            <TabsContent value="code" className="min-w-0">
              <CodeView key={active.id} file={active} outcome={outcome} good={good} onChange={(source) => setSource(active.id, source)} className="lg:h-[min(68dvh,720px)] lg:min-h-[360px]" />
            </TabsContent>
          </Tabs>
        </section>

        {/* Tools ------------------------------------------------------------------------- */}
        <aside className="min-w-0 lg:col-span-2 xl:sticky xl:top-[4.5rem] xl:col-span-1 xl:max-h-[calc(100dvh-5.5rem)] xl:overflow-x-hidden xl:overflow-y-auto xl:pr-3" aria-label="Tools">
          <Tabs value={panel} onValueChange={setPanel} className="gap-4">
            <TabsList className="w-full">
              <TabsTrigger value="optimize" className="flex-1">
                Optimise
              </TabsTrigger>
              <TabsTrigger value="edit" className="flex-1">
                Edit
              </TabsTrigger>
              <TabsTrigger value="export" className="flex-1">
                Export
              </TabsTrigger>
            </TabsList>
            <TabsContent value="optimize">
              <OptimizePanel settings={settings} onChange={setSettings} />
            </TabsContent>
            <TabsContent value="edit">
              <EditPanel key={active.id} file={active} onCommit={(source) => commit(active.id, source)} onUndo={() => undo(active.id)} onRedo={() => redo(active.id)} />
            </TabsContent>
            <TabsContent value="export" inert={updatingSample} aria-busy={updatingSample}>
              <ExportPanel svg={good ? good.output : null} name={active.name} width={outputSize?.width ?? 300} height={outputSize?.height ?? 150} />
            </TabsContent>
          </Tabs>
        </aside>
      </div>
    </div>
  );
}
