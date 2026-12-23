/** One file through the whole pipeline: read, strip what is unsafe, optimise in a worker, weigh. */
import type { Run } from "./optimize";
import { type Dimensions, parseSvg, readDimensions } from "./parse";
import type { Settings } from "./plugins";
import { EMPTY_REPORT, type SanitizeReport, sanitizeSvg } from "./sanitize";
import type { Sizes } from "./weigh";
import type { Job, News, Reply } from "./worker";

type About = { source: string; settings: Settings };
export type Result = About &
  Run & {
    status: "ok";
    removed: SanitizeReport;
    before: Sizes;
    after: Sizes;
    dimensions: Dimensions;
  };
export type Failure = About & {
  status: "error";
  /** Where the problem is: in the markup itself, or raised by the optimiser. */
  stage: "parse" | "optimize";
  message: string;
  line?: number;
  column?: number;
  bytes: number;
};
export type Outcome = Result | Failure;

export type Engine = {
  /** Null when a newer request took the place of this one before it could begin. `tell` hears from time to time which step a large file is at. */
  process: (source: string, settings: Settings, tell?: (step: string) => void) => Promise<Outcome | null>;
  /** Ends the worker. The next request starts a new one. */
  stop: () => void;
};

type Waiting = { job: Job; answer: (reply: Reply | null) => void; tell?: (step: string) => void; since: number };
/** A run that takes longer than this is given up as soon as something newer is asked for. */
const patience = 1200;
let count = 0;

/** Works on one request at a time. While it is busy only the newest one waits, all older ones are dropped. */
export function createEngine(): Engine {
  let worker: Worker | null = null;
  let current: Waiting | null = null;
  let next: Waiting | null = null;

  const finish = (reply: Reply | null) => {
    current?.answer(reply);
    current = null;
    if (next) begin(next);
  };
  const stop = () => {
    worker?.terminate();
    worker = null;
  };
  const begin = (waiting: Waiting) => {
    current = waiting;
    next = null;
    waiting.since = performance.now();
    if (!worker) {
      worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker.addEventListener("message", ({ data }: MessageEvent<Reply | News>) => {
        if (data.id !== current?.job.id) return;
        if ("step" in data) current.tell?.(data.step);
        else finish(data);
      });
      worker.addEventListener("error", (event) => {
        event.preventDefault();
        stop();
        finish(current && { id: current.job.id, ok: false, message: event.message || "The optimiser could not be loaded.", before: { raw: 0, gzip: 0 } });
      });
    }
    worker.postMessage(waiting.job);
  };

  return {
    stop: () => {
      stop();
      next?.answer(null);
      next = null;
      finish(null);
    },
    process: async (source, settings, tell) => {
      const about = { source, settings };
      const parsed = parseSvg(source);
      if (!parsed.ok) return { ...about, status: "error", stage: "parse", message: parsed.message, line: parsed.line, column: parsed.column, bytes: new Blob([source]).size };
      const dimensions = readDimensions(parsed.root);
      const { svg: clean, report: removed } = settings.sanitize ? sanitizeSvg(source) : { svg: source, report: EMPTY_REPORT };
      count += 1;
      const job: Job = { id: count, source, clean, settings };
      const reply = await new Promise<Reply | null>((answer) => {
        const waiting = { job, answer, tell, since: 0 };
        if (!current) begin(waiting);
        else {
          next?.answer(null);
          next = waiting;
          if (performance.now() - current.since > patience) {
            stop();
            finish(null);
          }
        }
      });
      if (!reply) return null;
      if (!reply.ok) return { ...about, status: "error", stage: "optimize", message: reply.message, bytes: reply.before.raw };
      const { output, steps, left, moving, taken, takers, finer, before, after } = reply;
      return { ...about, status: "ok", output, steps, left, moving, taken, takers, finer, removed, before, after, dimensions };
    },
  };
}
