"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/use-locale";
import { sampleCopy } from "@/lib/svg/sample-copy";
import { type Outcome, processSvg } from "@/lib/svg/optimize";
import { looksLikeSvg, normalizeInput } from "@/lib/svg/parse";
import type { Settings } from "@/lib/svg/plugins";
import { compareSvgs, type Diff } from "@/lib/svg/raster";

export type SvgFile = {
  id: string;
  name: string;
  bundled?: boolean;
  /** The markup exactly as it was added. "Reset" goes back to it. */
  original: string;
  /** The markup being worked on: the original plus any edits. */
  source: string;
  past: string[];
  future: string[];
};

type OkOutcome = Extract<Outcome, { status: "ok" }>;
export type DiffEntry = { source: string; output: string; diff: Diff | null };

export type AddResult = { added: number; rejected: string[]; tooLarge: string[] };

/** Anything bigger is almost certainly a bitmap wrapped in SVG, and would freeze the page. */
export const MAX_SVG_BYTES = 12 * 1024 * 1024;
const HISTORY_LIMIT = 60;

let nextId = 1;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// Translate pristine bundled templates only. The first edit freezes the exact text the user saw,
// including the reset target and history. A pasted or uploaded file never enters this path.
function materialize(file: SvgFile, lang: string): SvgFile {
  if (!file.bundled) return file;
  const source = sampleCopy(file.original, lang);
  return { ...file, source, original: source };
}

export function useWorkspace(settings: Settings) {
  const lang = useLocale();
  const [entries, setFiles] = useState<SvgFile[]>([]);
  const files = useMemo(() => entries.map((file) => materialize(file, lang)), [entries, lang]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  /** The most recent successful result per file, shown while the markup is temporarily invalid. */
  const [lastGood, setLastGood] = useState<Record<string, OkOutcome>>({});
  const [diffs, setDiffs] = useState<Record<string, DiffEntry>>({});
  const [busy, setBusy] = useState(false);

  const outcomeCache = useRef(new Map<string, Outcome>());
  const goodCache = useRef(new Map<string, OkOutcome>());
  const diffCache = useRef(new Map<string, DiffEntry>());

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(
      async () => {
        const live = new Set(files.map((f) => f.id));
        for (const cache of [outcomeCache.current, goodCache.current, diffCache.current]) {
          for (const id of Array.from(cache.keys())) if (!live.has(id)) cache.delete(id);
        }
        // The file on screen goes first, so its preview updates before the rest of the batch.
        const ordered = [...files].sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId));
        const stale = ordered.filter((file) => {
          const known = outcomeCache.current.get(file.id);
          return !(known && known.source === file.source && known.settings === settings);
        });
        if (stale.length > 0) setBusy(true);
        for (const file of stale) {
          const outcome = await processSvg(file.source, settings);
          if (cancelled) return;
          outcomeCache.current.set(file.id, outcome);
          if (outcome.status === "ok") goodCache.current.set(file.id, outcome);
          setOutcomes(Object.fromEntries(outcomeCache.current));
          setLastGood(Object.fromEntries(goodCache.current));
          await pause();
          if (cancelled) return;
        }
        setOutcomes(Object.fromEntries(outcomeCache.current));
        setLastGood(Object.fromEntries(goodCache.current));
        setBusy(false);

        for (const file of ordered) {
          const outcome = outcomeCache.current.get(file.id);
          if (!outcome || outcome.status !== "ok") continue;
          const known = diffCache.current.get(file.id);
          if (known && known.source === outcome.source && known.output === outcome.output) continue;
          let diff: Diff | null = null;
          try {
            diff = await compareSvgs(outcome.source, outcome.output);
          } catch {
            diff = null;
          }
          if (cancelled) return;
          diffCache.current.set(file.id, { source: outcome.source, output: outcome.output, diff });
          setDiffs(Object.fromEntries(diffCache.current));
        }
      },
      files.length > 0 ? 140 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [files, settings, activeId]);

  const addSvgs = useCallback((items: { name: string; text: string; bundled?: boolean }[]): AddResult => {
    const result: AddResult = { added: 0, rejected: [], tooLarge: [] };
    const fresh: SvgFile[] = [];
    for (const item of items) {
      if (item.text.length > MAX_SVG_BYTES) {
        result.tooLarge.push(item.name);
        continue;
      }
      if (!looksLikeSvg(item.text)) {
        result.rejected.push(item.name);
        continue;
      }
      const source = normalizeInput(item.text);
      fresh.push({ id: `svg-${nextId++}`, name: item.name, bundled: item.bundled, original: source, source, past: [], future: [] });
    }
    result.added = fresh.length;
    if (fresh.length > 0) {
      setFiles((previous) => [...previous, ...fresh]);
      setActiveId(fresh[0].id);
    }
    return result;
  }, []);

  /** Typing in the code view. The text area keeps its own undo history for this. */
  const setSource = useCallback((id: string, source: string) => {
    setFiles((previous) => previous.map((f) => (f.id === id ? { ...materialize(f, lang), bundled: false, source } : f)));
  }, [lang]);

  /** An edit made by a tool. The previous markup is remembered so it can be undone. */
  const commit = useCallback((id: string, source: string) => {
    setFiles((previous) => previous.map((entry) => {
      if (entry.id !== id) return entry;
      const file = materialize(entry, lang);
      if (file.source === source) return entry;
      return { ...file, bundled: false, source, past: [...file.past, file.source].slice(-HISTORY_LIMIT), future: [] };
    }));
  }, [lang]);

  const undo = useCallback((id: string) => {
    setFiles((previous) =>
      previous.map((f) => (f.id === id && f.past.length > 0 ? { ...f, source: f.past[f.past.length - 1], past: f.past.slice(0, -1), future: [f.source, ...f.future] } : f)),
    );
  }, []);

  const redo = useCallback((id: string) => {
    setFiles((previous) =>
      previous.map((f) => (f.id === id && f.future.length > 0 ? { ...f, source: f.future[0], past: [...f.past, f.source], future: f.future.slice(1) } : f)),
    );
  }, []);

  const remove = useCallback((id: string) => {
    setFiles((previous) => previous.filter((f) => f.id !== id));
  }, []);

  const clear = useCallback(() => {
    setFiles([]);
    setActiveId(null);
  }, []);

  const active = files.find((f) => f.id === activeId) ?? files[0] ?? null;

  return { files, active, outcomes, lastGood, diffs, busy, addSvgs, setActiveId, setSource, commit, undo, redo, remove, clear };
}
