import { PLUGIN_BY_ID } from "./plugins";

/** Steps of the measurement that are not plugins of SVGO. */
const OWN: Record<string, string> = {
  clean: "Strip scripts and external references",
  blanks: "Drop line breaks and indents",
  pretty: "Prettify output",
};

/** What a step is called, in English: translate it where it is shown. */
export const stepName = (id: string): string => OWN[id] ?? PLUGIN_BY_ID.get(id)?.label ?? id;
