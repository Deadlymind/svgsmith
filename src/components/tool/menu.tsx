"use client";
import { type ReactNode, useId, useRef } from "react";

/** A button with a list that opens below it, never leaves the window and closes as soon as something is chosen. */
export function Menu({ label, className = "icon-button", button, children }: { label: string; className?: string; button: ReactNode; children: ReactNode }) {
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
      <div
        ref={list}
        id={id}
        popover="auto"
        className="menu"
        role="group"
        aria-label={label}
        onToggle={(event) => event.newState === "open" && place()}
        onClick={(event) => (event.target as Element).closest("button") && event.currentTarget.hidePopover()}
      >
        {children}
      </div>
    </>
  );
}
