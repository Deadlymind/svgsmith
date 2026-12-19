"use client";

import { useMemo, useState } from "react";
import { CircleAlert, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format";
import { copyText } from "@/lib/svg/download";
import type { Outcome } from "@/lib/svg/optimize";
import { svgDataUri } from "@/lib/svg/raster";
import { cn } from "@/lib/utils";
import { CodeBlock, CodeEditor } from "./code-editor";
import type { SvgFile } from "./use-workspace";

type Pane = "source" | "output";
type OkOutcome = Extract<Outcome, { status: "ok" }>;

interface CodeViewProps {
  file: SvgFile;
  /** Result for the markup as it is right now, if it has been computed. */
  outcome: Outcome | undefined;
  /** Most recent successful result, shown while the markup is invalid. */
  good: OkOutcome | undefined;
  onChange: (source: string) => void;
  className?: string;
}

export function CodeView({ file, outcome, good, onChange, className }: CodeViewProps) {
  const [pane, setPane] = useState<Pane>("source");
  const error = outcome && outcome.status === "error" && outcome.source === file.source ? outcome : null;
  const previewMarkup = pane === "output" ? good?.output : good?.source;
  const previewUri = useMemo(() => (previewMarkup ? svgDataUri(previewMarkup) : null), [previewMarkup]);
  const copy = async (text: string) => {
    if (await copyText(text)) toast.success("Markup copied");
    else toast.error("Your browser blocked the clipboard.");
  };

  return (
    <div className={cn("grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]", className)}>
      <div className="flex min-h-0 min-w-0 flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border bg-muted/50 p-0.5" role="radiogroup" aria-label="Which markup to show">
            {(
              [
                ["source", "Source (editable)"],
                ["output", "Optimised output"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={pane === id}
                onClick={() => setPane(id)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  pane === id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="tabular ml-auto text-xs text-muted-foreground">
            {pane === "source" ? (outcome ? formatBytes(outcome.before.raw) : "") : good ? formatBytes(good.after.raw) : ""}
          </span>
          <Button variant="outline" size="sm" onClick={() => copy(pane === "source" ? file.source : (good?.output ?? ""))} disabled={pane === "output" && !good}>
            <Copy /> Copy
          </Button>
        </div>
        {pane === "source" ? (
          <CodeEditor value={file.source} onChange={onChange} errorLine={error?.line} label={`Source of ${file.name}`} className="min-h-72 flex-1" />
        ) : good ? (
          <CodeBlock code={good.output} label={`Optimised markup of ${file.name}`} className="min-h-72 flex-1" />
        ) : (
          <div className="flex min-h-72 flex-1 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">No optimised output yet.</div>
        )}
        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[13px]">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
            <div className="min-w-0">
              <span className="font-medium">
                {error.stage === "parse" ? (error.line ? `Line ${error.line}${error.column ? `, column ${error.column}` : ""}: ` : "Invalid SVG: ") : "The optimiser stopped: "}
              </span>
              <span className="break-words">{error.message}</span>
            </div>
          </div>
        )}
      </div>

      <div className="flex min-h-0 min-w-0 flex-col gap-2">
        <div className="flex h-[30px] items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Live preview · {pane === "output" ? "optimised" : "source"}</span>
          {error && good && <span className="text-xs text-ember">Showing the last valid version</span>}
        </div>
        <div className={cn("canvas-checker relative flex min-h-56 flex-1 items-center justify-center overflow-hidden rounded-lg border p-4", error && "opacity-70")}>
          {previewUri ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUri} alt={`Preview of ${file.name}`} className="max-h-full max-w-full object-contain" style={{ minWidth: "40%", maxHeight: 420 }} />
          ) : (
            <span className="rounded-md bg-background/80 px-3 py-1.5 text-sm text-muted-foreground">Nothing to preview until the markup is valid.</span>
          )}
        </div>
      </div>
    </div>
  );
}
