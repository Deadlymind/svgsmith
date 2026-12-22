"use client";
import Link from "next/link";
import { useMemo } from "react";
import { t } from "@/i18n";
import { useHistory } from "@/kit";
import { Stage } from "@/components/parts/stage";
import { usePoints } from "@/components/parts/use-points";
import { pointsOf, readDrawing } from "@/lib/svg/drawing";
import { useLocale } from "@/use-locale";
import "./lost.css";

const digits = (stray: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 28"><path fill="#0b7a75" fill-rule="evenodd" d="M12 3h5v13h3v4h-3v5h-5v-5H2v-4zM12 9.5V16H7.4z"/><path fill="#11625e" fill-rule="evenodd" d="M24 3h7l3 3v16l-3 3h-7l-3-3V6zM26 7.5v13h3v-13z"/><path fill="#0b7a75" fill-rule="evenodd" d="M45 3h5v13${stray}h-3v5h-5v-5H35v-4zM45 9.5V16h-4.6z"/></svg>`;
/** One corner of the last digit is far away from where it belongs. */
const ASTRAY = digits("L53 26V20");
const HOME = { x: 53, y: 16 };

/** The number of the error as a drawing with one point out of place. It can be dragged back. */
export function Lost() {
  useLocale();
  const history = useHistory(ASTRAY);
  const { value: source, set, amend } = history;
  const points = usePoints({ source, output: source, digits: 1, change: (next, how) => (how === "on" ? amend(next) : set(next, how === "nudge" ? how : undefined)) });
  const box = points.drawing?.box ?? { x: 0, y: 0, width: 54, height: 28 };
  const mended = useMemo(() => {
    const last = readDrawing(source)?.shapes.at(-1);
    return last ? pointsOf(last).some(({ nodes }) => nodes.some(({ x, y }) => Math.hypot(x - HOME.x, y - HOME.y) < 1)) : false;
  }, [source]);
  return (
    <section className="lost">
      <Stage svg={source} alt={t("The number 404")} box={box} points={points} showPoints diff={null} step={0.5} />
      <p className="unseen" id="stage-keys">
        Page Up and Page Down choose a point, the arrow keys move it, Delete removes it.
      </p>
      <div className="lost-text">
        <h1>Page not found</h1>
        <p role="status">{mended ? t("Much better. The page is still missing, though.") : t("One point of this address must be in the wrong place, like the one in the drawing. That one can be dragged back.")}</p>
        <div className="row">
          <Link className="button main" href="/optimize/">
            Open the optimiser
          </Link>
          <Link className="button" href="/">
            Home
          </Link>
        </div>
      </div>
    </section>
  );
}
