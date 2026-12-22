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
const FIRST = "first";
/** The place in the storage of the browser. The privacy page looks there too. */
export const DRAFT = "work";

const untouched = ({ items: [first, ...others] }: Work, name: string): boolean => first?.id === FIRST && !others.length && first.source === first.original && name !== "";

let made = 0;
const newId = (): string => {
  made += 1;
  return `${Date.now().toString(36)}-${made}`;
};

/** Puts files on top of what is there. The drawing the tool opens with, called `sample`, makes room for them. */
function adding(files: Incoming[], settings: Partial<Settings> | undefined, sample: string): (now: Work) => Work {
  const fresh = files.map(({ name, text }): Item => ({ id: newId(), name, source: text, original: text }));
  return (now) => {
    const kept = untouched(now, sample) ? [] : now.items;
    // A second click on the same sample, or a file dropped twice, shows the one that is already there.
    const there = (one: Item) => kept.find((item) => item.name === one.name && item.original === one.original && item.source === one.source);
    return {
      items: [...kept, ...fresh.filter((one) => !there(one))],
      active: fresh.length > 1 ? null : (there(fresh[0]) ?? fresh[0]).id,
      settings: settings ? { ...now.settings, ...settings } : now.settings,
    };
  };
}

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
  show: (id: string | null) => void;
  /** `label` joins a row of small changes into one step. "on" goes on with the last step. */
  edit: (source: string, label?: string) => void;
  editAll: (change: (item: Item) => string) => void;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  clear: () => void;
  /** What is new in the settings, or how it follows from what is set. */
  set: (settings: Partial<Settings> | ((now: Settings) => Partial<Settings>), label?: string) => void;
};

export function useWork(first: { name: string; source: string }): Desk {
  const history = useHistory<Work>(() => ({ items: [{ id: FIRST, name: first.name, source: first.source, original: first.source }], active: FIRST, settings: DEFAULT_SETTINGS }), 120);
  const { value: work, set: change, amend, reset } = history;
  const { name: opening } = first;
  const sample = untouched(work, opening);
  // The untouched drawing is nothing worth keeping, unless somebody changed it and took that back: then it has to come back like this.
  const [touched, setTouched] = useState(false);
  if (!sample && !touched) setTouched(true);
  const empty = !work.items.length;
  const draft = useDraft<Work>(DRAFT, empty || sample ? null : work, (kept) => {
    const tidied = tidy(kept);
    if (tidied) reset(tidied);
  });

  // Files may arrive before the last draft has been read, and somebody may already have chosen a preset. All of it is put on top of the draft.
  const [early, setEarly] = useState<{ next: (now: Work) => Work; label?: string }[]>([]);
  const { ready, forget } = draft;
  // Whoever removes the last file, by a button or by Redo, finds nothing of it in the browser any more.
  useEffect(() => {
    if (ready && empty && early.length) void forget();
  }, [ready, empty, forget, early.length]);
  const put = useCallback(
    (next: (now: Work) => Work, label?: string) => {
      change(next, label);
      if (!ready && label === "never") setEarly((now) => [...now, { next, label }]);
    },
    [ready, change],
  );
  const add = useCallback(
    (files: Incoming[], settings?: Partial<Settings>) => {
      if (files.length) put(adding(files, settings, opening));
    },
    [put, opening],
  );

  const settled = useRef(false);
  useEffect(() => {
    if (!ready || settled.current) return;
    settled.current = true;
    // Without a draft the settings of the last visit still count.
    amend((now) => {
      const settings = loadSettings();
      return untouched(now, opening) && JSON.stringify(settings) !== JSON.stringify(now.settings) ? { ...now, settings } : now;
    });
  }, [ready, amend, opening]);
  useEffect(() => {
    if (!ready || !early.length) return;
    const timer = setTimeout(() => {
      for (const { next, label } of early) change(next, label);
      setEarly([]);
    });
    return () => clearTimeout(timer);
  }, [ready, early, change]);
  useEffect(() => {
    if (settled.current) saveSettings(work.settings);
  }, [work.settings]);

  return {
    work,
    item: work.items.find(({ id }) => id === work.active) ?? null,
    history,
    draft,
    sample,
    add,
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
    remove: (id) =>
      change((now) => {
        const at = now.items.findIndex((item) => item.id === id);
        const items = now.items.filter((item) => item.id !== id);
        if (items.length === 1) return { ...now, items, active: items[0].id };
        return { ...now, items, active: now.active === id ? (items[Math.min(at, items.length - 1)]?.id ?? null) : now.active };
      }),
    clear: () => change((now) => ({ ...now, items: [], active: null })),
    set: (settings, label) => put((now) => ({ ...now, settings: { ...now.settings, ...(typeof settings === "function" ? settings(now.settings) : settings) } }), label),
  };
}
