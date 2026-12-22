"use client";
import { type ReactNode, useId, useRef } from "react";

/** A button with a list that opens below it and never leaves the window. */
export function Menu({ label, className = "icon-button", button, children }: { label: string; className?: string; button: ReactNode; children: (close: () => void) => ReactNode }) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const place = () => {
    const [from, sheet] = [opener.current?.getBoundingClientRect(), list.current];
    if (!from || !sheet) return;
    const { offsetWidth: width } = sheet;
    const rtl = getComputedStyle(sheet).direction === "rtl";
    sheet.style.top = `${from.bottom + 6}px`;
    sheet.style.left = `${Math.max(8, Math.min(rtl ? from.right - width : from.left, window.innerWidth - width - 8))}px`;
    sheet.style.maxHeight = `${Math.max(180, window.innerHeight - from.bottom - 18)}px`;
  };
  return (
    <>
      <button ref={opener} type="button" className={className} aria-label={label} title={label} popoverTarget={id}>
        {button}
      </button>
      <div ref={list} id={id} popover="auto" className="menu" aria-label={label} onToggle={(event) => event.newState === "open" && place()}>
        {children(() => list.current?.hidePopover())}
      </div>
    </>
  );
}
