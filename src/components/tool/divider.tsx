"use client";
import type { KeyboardEvent, PointerEvent } from "react";
import { t } from "@/i18n";

const [least, most] = [0.25, 0.8];
const fitting = (share: number) => Math.min(most, Math.max(least, share));

/** Between the board and the code. On narrow screens the code is a drawer, and there is nothing to divide. */
export function Divider({ share, onShare }: { share: number; onShare: (share: number) => void }) {
  const drag = (event: PointerEvent<HTMLElement>) => {
    const bench = event.currentTarget.parentElement;
    if (!bench || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { left, right, width } = bench.getBoundingClientRect();
    onShare(fitting((getComputedStyle(bench).direction === "rtl" ? right - event.clientX : event.clientX - left) / width));
  };
  const key = (event: KeyboardEvent<HTMLElement>) => {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const by = ({ ArrowLeft: -0.04 * rtl, ArrowRight: 0.04 * rtl, Home: -1, End: 1 } as Record<string, number | undefined>)[event.key];
    if (!by) return;
    event.preventDefault();
    onShare(fitting(share + by));
  };
  return (
    // A separator that takes the focus is a control with a value, and there is no element for it.
    <div
      className="divider"
      role="separator"
      aria-orientation="vertical"
      tabIndex={0}
      aria-label={t("Divider between the drawing and the code")}
      aria-valuemin={least * 100}
      aria-valuemax={most * 100}
      aria-valuenow={Math.round(share * 100)}
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={drag}
      onDoubleClick={() => onShare(0.6)}
      onKeyDown={key}
    />
  );
}
