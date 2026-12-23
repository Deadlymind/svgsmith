// SVGO takes a while on large files. Here it does not hold up the page.
import { optimize } from "svgo/browser";
import { bytesOf, run, type Run } from "./optimize";
import type { Settings } from "./plugins";
import { measure, type Sizes } from "./weigh";

/** `source` is the file as it came, `clean` is what the sanitiser left of it. */
export type Job = { id: number; source: string; clean: string; settings: Settings };
export type Reply = { id: number } & (({ ok: true; before: Sizes; after: Sizes } & Run) | { ok: false; message: string; before: Sizes });
/** What it is busy with. Only sent when a file takes long. */
export type News = { id: number; step: string };

const often = 400;

addEventListener("message", async ({ data }: MessageEvent<Job>) => {
  const { id, source, clean, settings } = data;
  let reply: Reply;
  let told = performance.now();
  const tell = (step: string) => {
    const now = performance.now();
    if (now - told < often) return;
    told = now;
    postMessage({ id, step } satisfies News);
  };
  const before = await measure(source);
  try {
    const made = run(optimize, clean, settings, tell);
    const taken = before.raw - bytesOf(clean);
    reply = { ...made, id, ok: true, steps: taken ? [{ id: "clean", saved: taken }, ...made.steps] : made.steps, before, after: await measure(made.output) };
  } catch (error) {
    const reason = (error as { reason?: unknown }).reason;
    reply = { id, ok: false, message: typeof reason === "string" ? reason : error instanceof Error ? error.message : String(error), before };
  }
  postMessage(reply);
});
