"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { difference } from "@/components/parts/use-difference";
import { inBackground, stopBackground } from "@/lib/svg/background";
import { createEngine, type Engine, type Outcome, type Result } from "@/lib/svg/engine";
import type { Settings } from "@/lib/svg/plugins";
import { type Judged, verdictOf } from "@/lib/svg/raster";
import type { Item, Work } from "./use-work";

type Kept = { latest: Outcome; good: Result | null };

const isFresh = (kept: Kept | undefined, item: Item, settings: Settings): boolean => kept?.latest.source === item.source && kept.latest.settings === settings;
const add = (before: ReadonlyMap<string, Kept>, answers: readonly [string, Outcome][]): ReadonlyMap<string, Kept> => {
  const next = new Map(before);
  for (const [id, outcome] of answers) next.set(id, { latest: outcome, good: outcome.status === "ok" ? outcome : (before.get(id)?.good ?? null) });
  return next;
};

/** Whether a file still looks the same. */
export type Check = { source: string; output: string; diff: Judged | null };
export type Verdict = "same" | "traces" | "different" | "unknown";

export type Results = {
  /** The answer for exactly this markup and these settings, or undefined while it is being worked out. */
  outcome: (item: Item) => Outcome | undefined;
  /** The last result that worked, to keep something on show while the markup has a mistake. */
  last: (item: Item) => Result | null;
  verdict: (item: Item) => Verdict;
  /** Whether its drawing would be lost on a dark or on a light board. */
  ink: (item: Item) => Judged["ink"];
  /** How many files still wait for their result. */
  waiting: number;
  /** The step a large file is at. Null for the usual ones, which are done before anybody could read it. */
  doing: (item: Item) => string | null;
};

const judged = ({ changed, pixels, patch, blank, ink, ratioChanged, symbols }: Judged): Judged => ({ changed, pixels, patch, blank, ink, ratioChanged, symbols });

/** Optimises the file on the bench at once and all others behind it, each in a worker of its own. */
export function useResults({ items, active, settings }: Work, first: Result): Results {
  const front = useRef<Engine | null>(null);
  const [kept, setKept] = useState<ReadonlyMap<string, Kept>>(() => new Map([[items[0]?.id ?? "", { latest: first, good: first }]]));
  const [checks, setChecks] = useState<ReadonlyMap<string, Check>>(new Map());
  const [doing, setDoing] = useState<{ id: string; step: string } | null>(null);
  const now = useRef(kept);
  useEffect(() => {
    now.current = kept;
  }, [kept]);
  const bench = useRef({ items, settings });
  useLayoutEffect(() => {
    bench.current = { items, settings };
  }, [items, settings]);
  /**
   * Answers for something that has changed again are worth showing while the right one is on its way. They never take
   * the place of the right one, which is there already when somebody undoes a change faster than it was worked out.
   */
  const take = useCallback((answers: readonly [string, Outcome][]) => {
    const { items: wanted, settings: set } = bench.current;
    setKept((before) => {
      const news = answers.filter(([id]) => !wanted.some((one) => one.id === id && isFresh(before.get(id), one, set)));
      return news.length ? add(before, news) : before;
    });
  }, []);
  useEffect(
    () => () => {
      front.current?.stop();
      front.current = null;
      stopBackground();
    },
    [],
  );

  const item = items.find(({ id }) => id === active);
  const settled = !item || isFresh(kept.get(item.id), item, settings);
  useEffect(() => {
    if (!item || settled) return;
    // While somebody drags a point every answer is worth showing, also the one that is already outdated.
    const timer = setTimeout(
      () => {
        front.current ??= createEngine();
        const tell = (step: string) => setDoing({ id: item.id, step });
        void front.current.process(item.source, settings, tell).then((outcome) => {
          if (!outcome) return;
          setDoing(null);
          take([[item.id, outcome]]);
        });
      },
      item.source.length > 200_000 ? 220 : 16,
    );
    return () => clearTimeout(timer);
  }, [item, settings, settled, take]);

  useEffect(() => {
    const stale = items.filter((one) => one.id !== active && !isFresh(now.current.get(one.id), one, settings));
    if (!stale.length) return;
    let live = true;
    const timer = setTimeout(async () => {
      let ready: [string, Outcome][] = [];
      let shown = performance.now();
      const show = () => {
        const some = ready;
        ready = [];
        shown = performance.now();
        take(some);
      };
      for (const one of stale) {
        const outcome = await inBackground(one.source, settings, () => live);
        if (!live) break;
        if (outcome) ready.push([one.id, outcome]);
        // Hundreds of files would otherwise draw the list hundreds of times.
        if (performance.now() - shown > 150) show();
      }
      if (ready.length) show();
    }, 40);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [items, active, settings, take]);

  // The comparison takes the page a moment for every file, so it waits until all results are there.
  const waiting = items.filter((one) => !isFresh(kept.get(one.id), one, settings)).length;
  useEffect(() => {
    if (waiting) return;
    const open = items.flatMap((one) => {
      const result = kept.get(one.id)?.latest;
      const known = checks.get(one.id);
      return result?.status === "ok" && !(known?.source === result.source && known.output === result.output) ? [{ id: one.id, source: result.source, output: result.output }] : [];
    });
    if (!open.length) return;
    let live = true;
    const timer = setTimeout(async () => {
      const { id, source, output } = open.find((one) => one.id === active) ?? open[0];
      const full = await difference(source, output);
      if (!live) return;
      const diff = full && judged(full);
      setChecks((before) => new Map(before).set(id, { source, output, diff }));
    }, 60);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [items, active, kept, checks, waiting]);

  return useMemo(() => {
    const outcome = (one: Item) => {
      const found = kept.get(one.id);
      return isFresh(found, one, settings) ? found?.latest : undefined;
    };
    const check = (one: Item) => {
      const [found, result] = [checks.get(one.id), outcome(one)];
      return found && result?.status === "ok" && found.source === result.source && found.output === result.output ? found : undefined;
    };
    return {
      outcome,
      last: (one) => kept.get(one.id)?.good ?? null,
      verdict: (one) => {
        const found = check(one);
        const verdict = found?.diff ? verdictOf(found.diff) : "blank";
        return verdict === "blank" ? "unknown" : verdict;
      },
      ink: (one) => checks.get(one.id)?.diff?.ink ?? null,
      waiting,
      doing: (one) => (doing?.id === one.id && !outcome(one) ? doing.step : null),
    };
  }, [kept, checks, settings, waiting, doing]);
}
