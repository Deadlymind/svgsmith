"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Draft, type History, useDraft, useHistory } from "@/kit";
import type { Incoming } from "@/lib/svg/incoming";
import { DEFAULT_SETTINGS, loadSettings, PLUGINS, saveSettings, type Settings } from "@/lib/svg/plugins";

export type Item = {
  id: string;
  name: string;
  /** The markup that is worked on. */
  source: string;
  /** The markup as it came in. */
  original: string;
};

/** Everything that can be undone, and everything that is kept for the next visit. */
export type Work = {
  items: Item[];
  /** The file on the bench, or null for the whole set. */
  active: string | null;
  settings: Settings;
};

/** The drawing the tool opens with on a first visit. It makes room as soon as a real file arrives. */
export const FIRST = "first";

const untouched = (work: Work): boolean => work.items.length === 1 && work.items[0].id === FIRST && work.items[0].source === work.items[0].original;

let made = 0;
const newId = (): string => {
  made += 1;
  return `${Date.now().toString(36)}-${made}`;
};

/** A draft may come from an older version of the app, with other steps in its list. */
function tidy(kept: Work): Work | null {
  const items = Array.isArray(kept?.items) ? kept.items.filter((item) => typeof item?.source === "string" && typeof item.name === "string" && typeof item.id === "string") : [];
  if (!items.length) return null;
  const settings: Settings = { ...DEFAULT_SETTINGS, ...kept.settings, plugins: Object.fromEntries(PLUGINS.map(({ id, default: on }) => [id, kept.settings?.plugins?.[id] ?? on])) };
  const active = items.some(({ id }) => id === kept.active) ? kept.active : items.length > 1 ? null : items[0].id;
  return { items: items.map((item) => ({ ...item, original: item.original ?? item.source })), active, settings };
}

export type Desk = {
  work: Work;
  /** The file on the bench. */
  item: Item | null;
  history: History<Work>;
  draft: Draft;
  /** True while the drawing the tool opens with is all there is. */
  sample: boolean;
  add: (files: Incoming[], settings?: Partial<Settings>) => void;
  /** Files that take the place of everything on the bench. */
  replace: (files: Incoming[]) => void;
  show: (id: string | null) => void;
  /** `label` joins a row of small changes into one step. "on" goes on with the last step. */
  edit: (source: string, label?: string) => void;
  editAll: (change: (item: Item) => string) => void;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  clear: () => void;
  set: (settings: Partial<Settings>, label?: string) => void;
};

export function useWork(first: { name: string; source: string }): Desk {
  const history = useHistory<Work>(() => ({ items: [{ id: FIRST, name: first.name, source: first.source, original: first.source }], active: FIRST, settings: DEFAULT_SETTINGS }), 120);
  const { value: work, set: change, amend, reset } = history;
  const sample = untouched(work);
  const draft = useDraft<Work>("work", sample || !work.items.length ? null : work, (kept) => {
    const tidied = tidy(kept);
    if (tidied) reset(tidied);
  });

  // Files may arrive before the last draft has been read. They are put on top of it.
  const [early, setEarly] = useState<{ files: Incoming[]; settings?: Partial<Settings> }[]>([]);
  const put = useCallback(
    (files: Incoming[], settings?: Partial<Settings>, alone = false) => {
      if (!files.length) return;
      const fresh = files.map(({ name, text }): Item => ({ id: newId(), name, source: text, original: text }));
      change((now) => {
        const kept = alone || untouched(now) ? [] : now.items;
        // A second click on the same sample, or a file dropped twice, shows the one that is already there.
        const there = (one: Item) => kept.find((item) => item.name === one.name && item.original === one.original && item.source === one.source);
        const added = fresh.filter((one) => !there(one));
        return {
          items: [...kept, ...added],
          active: fresh.length > 1 ? null : (there(fresh[0]) ?? fresh[0]).id,
          settings: settings ? { ...now.settings, ...settings } : now.settings,
        };
      });
    },
    [change],
  );
  const { ready } = draft;
  const add = useCallback(
    (files: Incoming[], settings?: Partial<Settings>) => {
      if (ready) put(files, settings);
      else setEarly((now) => [...now, { files, settings }]);
    },
    [ready, put],
  );

  const settled = useRef(false);
  useEffect(() => {
    if (!ready || settled.current) return;
    settled.current = true;
    // Without a draft the settings of the last visit still count.
    amend((now) => {
      const settings = loadSettings();
      return untouched(now) && JSON.stringify(settings) !== JSON.stringify(now.settings) ? { ...now, settings } : now;
    });
  }, [ready, amend]);
  useEffect(() => {
    if (!ready || !early.length) return;
    const timer = setTimeout(() => {
      for (const { files, settings } of early) put(files, settings);
      setEarly([]);
    });
    return () => clearTimeout(timer);
  }, [ready, early, put]);
  useEffect(() => {
    if (settled.current) saveSettings(work.settings);
  }, [work.settings]);

  const { forget } = draft;
  return {
    work,
    item: work.items.find(({ id }) => id === work.active) ?? null,
    history,
    draft,
    sample,
    add,
    replace: (files) => put(files, undefined, true),
    show: (id) => amend((now) => (now.active === id ? now : { ...now, active: id })),
    edit: (source, label) => {
      const next = (now: Work): Work => {
        const item = now.items.find(({ id }) => id === now.active);
        return !item || item.source === source ? now : { ...now, items: now.items.map((one) => (one === item ? { ...one, source } : one)) };
      };
      if (label === "on") amend(next);
      else change(next, label);
    },
    editAll: (edited) =>
      change((now) => {
        const items = now.items.map((item) => {
          const source = edited(item);
          return source === item.source ? item : { ...item, source };
        });
        return items.some((item, index) => item !== now.items[index]) ? { ...now, items } : now;
      }),
    rename: (id, name) => change((now) => ({ ...now, items: now.items.map((item) => (item.id === id ? { ...item, name } : item)) }), `name-${id}`),
    remove: (id) => {
      change((now) => {
        const at = now.items.findIndex((item) => item.id === id);
        const items = now.items.filter((item) => item.id !== id);
        if (items.length === 1) return { ...now, items, active: items[0].id };
        return { ...now, items, active: now.active === id ? (items[Math.min(at, items.length - 1)]?.id ?? null) : now.active };
      });
      if (work.items.length === 1) void forget();
    },
    clear: () => {
      change((now) => ({ ...now, items: [], active: null }));
      void forget();
    },
    set: (settings, label) => change((now) => ({ ...now, settings: { ...now.settings, ...settings } }), label),
  };
}
