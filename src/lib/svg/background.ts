/** One worker for everything that can wait: the other files, the stops of the ruler, steps that are only tried out. */
import { createEngine, type Engine, type Outcome } from "./engine";
import type { Settings } from "./plugins";

let engine: Engine | null = null;
let line: Promise<unknown> = Promise.resolve();

/** Takes its turn behind everything asked for before. Null when nobody wants the answer any more by then. */
export function inBackground(source: string, settings: Settings, wanted: () => boolean = () => true): Promise<Outcome | null> {
  const run = line.then(() => {
    if (!wanted()) return null;
    engine ??= createEngine();
    return engine.process(source, settings);
  });
  line = run.catch(() => null);
  return run;
}

export function stopBackground(): void {
  engine?.stop();
  engine = null;
}
