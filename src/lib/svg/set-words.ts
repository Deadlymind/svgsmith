import { t } from "@/i18n";
import type { Finding, Trait } from "./set";

export const TRAIT_NAMES: Record<Trait, string> = {
  box: "Grid",
  stroke: "Line width",
  ends: "Line ends",
  colours: "Colours",
  size: "Optical size",
};

/** "0 0 32 32" as people say it: 32 × 32. */
function gridText(box: string): string {
  const [x, y, width, height] = box.split(" ");
  return Number(x) || Number(y) ? box : `${width}\u00a0×\u00a0${height}`;
}

/** What is different about one file, in a sentence. */
export function describeFinding({ trait, is, should, fixable }: Finding): string {
  if (trait === "box") return t("Drawn on {is} instead of {should}", { is: gridText(is), should: gridText(should) });
  if (trait === "stroke") return t("Lines {is} wide instead of {should}", { is, should });
  if (trait === "ends") return t("Its lines end differently");
  if (trait === "colours") return fixable ? t("Has a colour of its own") : t("Has more than one colour");
  return is === "over" ? t("Reaches over the edge") : t("Fills {is}% of its box, the others {should}%", { is, should });
}
