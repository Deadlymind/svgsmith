"use client";
import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const listen = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};
/** In private windows nothing may be stored. Then it is kept as long as the page is open. */
const here = new Map<string, string>();
const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key) ?? here.get(key) ?? null;
  } catch {
    return here.get(key) ?? null;
  }
};

/** A small setting of the page itself, such as where the divider stands. */
export function useStored(name: string, initial: string): [value: string, set: (value: string) => void] {
  const key = `svgsmith:${name}`;
  const value = useSyncExternalStore(listen, () => read(key) ?? initial, () => initial);
  const set = useCallback(
    (next: string) => {
      here.set(key, next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // It counts until the page is closed.
      }
      for (const listener of listeners) listener();
    },
    [key],
  );
  return [value, set];
}
