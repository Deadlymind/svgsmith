import { plural } from "@/i18n";
import { someNames } from "@/lib/format";

/** Which files stay out, and why. */
export const brokenText = (names: readonly string[]): string =>
  plural(names.length, "{count} file is left out because its markup has an error: {names}", "{count} files are left out because their markup has errors: {names}", { names: someNames(names) });

export const Broken = ({ names }: { names: readonly string[] }) => (names.length ? <p className="note bad">{brokenText(names)}</p> : null);
