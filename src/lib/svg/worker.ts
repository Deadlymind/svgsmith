// SVGO takes a while on large files. Here it does not hold up the page.
import { optimize } from "svgo/browser";
import { measure, run, type Sizes, type Step } from "./optimize";
import type { Settings } from "./plugins";

/** `source` is the file as it came, `clean` is what the sanitiser left of it. */
export type Job = { id: number; source: string; clean: string; settings: Settings };
export type Reply = { id: number } & ({ ok: true; output: string; steps: Step[]; before: Sizes; after: Sizes } | { ok: false; message: string; before: Sizes });

addEventListener("message", ({ data }: MessageEvent<Job>) => {
  const before = measure(data.source);
  let reply: Reply;
  try {
    const { output, steps } = run(optimize, data.clean, data.settings);
    const taken = before.raw - measure(data.clean).raw;
    reply = { id: data.id, ok: true, output, steps: taken ? [{ id: "clean", saved: taken }, ...steps] : steps, before, after: measure(output) };
  } catch (error) {
    const reason = (error as { reason?: unknown }).reason;
    reply = { id: data.id, ok: false, message: typeof reason === "string" ? reason : error instanceof Error ? error.message : String(error), before };
  }
  postMessage(reply);
});
