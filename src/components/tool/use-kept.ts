"use client";
import { useState } from "react";

const kept = new Map<string, unknown>();

/** Like useState, but what was chosen outlives the drawer it was chosen in. A reload starts afresh. */
export function useKept<T>(key: string, initial: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : initial));
  return [
    value,
    (next) => {
      kept.set(key, next);
      setValue(next);
    },
  ];
}
