"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

import { memo, useMemo } from "react";
import { CircleAlert, Loader2, TriangleAlert, X } from "lucide-react";
import { formatBytes, formatPercent, percentSaved } from "@/lib/format";
import type { Outcome } from "@/lib/svg/optimize";
import { svgDataUri } from "@/lib/svg/raster";
import { cn } from "@/lib/utils";
import type { DiffEntry, SvgFile } from "./use-workspace";

/** The thumbnail is its own component so the data URI is only rebuilt when the markup changes. */
const Thumb = memo(function Thumb({ source }: { source: string }) {
  const uri = useMemo(() => svgDataUri(source), [source]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={uri} alt="" className="max-h-full max-w-full" loading="lazy" />;
});

interface FileListProps {
  files: SvgFile[];
  activeId: string | null;
  outcomes: Record<string, Outcome>;
  diffs: Record<string, DiffEntry>;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  className?: string;
}

export function FileList({ files, activeId, outcomes, diffs, onSelect, onRemove, className }: FileListProps) {
  useLocale();
  return (
    <ul className={cn("space-y-1", className)} aria-label="Files">
      {files.map((file) => {
        const outcome = outcomes[file.id];
        const fresh = outcome && outcome.source === file.source;
        const diff = diffs[file.id]?.diff;
        const selected = file.id === activeId;
        return (
          <li key={file.id} className="group relative">
            <button
              type="button"
              aria-current={selected ? "true" : undefined}
              onClick={() => onSelect(file.id)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg border px-2 py-1.5 pe-8 text-start outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                selected ? "border-brand/60 bg-brand-soft/70" : "border-transparent hover:bg-muted",
              )}
            >
              <span className="canvas-checker flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border" style={{ backgroundSize: "8px 8px" }}>
                <Thumb source={file.source} />
              </span>
              <span className="min-w-0 flex-1">
                <span dir="auto" translate="no" className="block truncate text-[13px] font-medium">{file.name}</span>
                <span className="tabular flex items-center gap-1.5 text-[11px] whitespace-nowrap text-muted-foreground">
                  {!outcome ? (
                    <>
                      <Loader2 className="size-3 animate-spin" aria-hidden="true" /> Optimising…
                    </>
                  ) : outcome.status === "error" ? (
                    <span className="flex items-center gap-1 text-destructive">
                      <CircleAlert className="size-3" aria-hidden="true" /> {outcome.stage === "parse" ? "Invalid markup" : "Could not optimise"}
                    </span>
                  ) : (
                    <>
                      <span dir="ltr" className="truncate">
                        {formatBytes(outcome.before.raw)} → {formatBytes(outcome.after.raw)}
                      </span>
                      <span dir="ltr" className={cn("font-medium", outcome.after.raw <= outcome.before.raw ? "text-brand" : "text-ember", !fresh && "opacity-50")}>
                        {formatPercent(percentSaved(outcome.before.raw, outcome.after.raw))}
                      </span>
                      {diff?.verdict === "different" && (
                        <span title="The optimised image looks different from the original">
                          <TriangleAlert className="size-3 text-ember" aria-label="Looks different from the original" />
                        </span>
                      )}
                    </>
                  )}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => onRemove(file.id)}
              translate="no"
              aria-label={t("Remove {file}", { file: file.name })}
              className="absolute top-1/2 end-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground opacity-60 outline-none hover:bg-background hover:text-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
