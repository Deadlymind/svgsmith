"use client";
import { useEffect } from "react";

const PRESSABLE = "a, button, label, input, select, summary";

/**
 * Some people double-click everything. The second half of a double click is not meant when the page has moved another
 * button under the pointer in the meantime, nor on buttons that hand out a file or open a drawer (`data-once`).
 */
export function useCalmClicks(): void {
  useEffect(() => {
    let first: Element | null = null;
    let unmeant = false;
    const press = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest(PRESSABLE) : null;
      if (event.detail < 2) first = target;
      unmeant = event.detail > 1 && target !== null && (target !== first || target.hasAttribute("data-once"));
    };
    const click = (event: MouseEvent) => {
      if (!unmeant || event.detail < 2) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("mousedown", press, true);
    window.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("mousedown", press, true);
      window.removeEventListener("click", click, true);
    };
  }, []);
}
