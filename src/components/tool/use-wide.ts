"use client";
import { useSyncExternalStore } from "react";

const query = (width: number) => window.matchMedia(`(min-width: ${width}px)`);

/** Whether the window is at least this wide. The server assumes it is, and tool.css hides what is not. */
export function useWide(width: number): boolean {
  return useSyncExternalStore(
    (listener) => {
      const wide = query(width);
      wide.addEventListener("change", listener);
      return () => wide.removeEventListener("change", listener);
    },
    () => query(width).matches,
    () => true,
  );
}
