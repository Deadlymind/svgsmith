"use client";

import { useRef, useState } from "react";
import { ClipboardPaste, FolderOpen, Shapes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { decodeSvgBytes } from "@/lib/svg/parse";
import { SAMPLES, type Sample } from "@/lib/svg/samples";
import { cn } from "@/lib/utils";

export const ACCEPT = ".svg,image/svg+xml";

/** Reads dropped or chosen files as text. Anything that is not SVG is filtered out later, by content. */
export async function readFiles(files: File[]): Promise<{ name: string; text: string }[]> {
  // One unreadable item (a folder dropped with the files) must not throw the readable ones away.
  const read = await Promise.allSettled(files.map(async (file) => ({ name: file.name || "untitled.svg", text: decodeSvgBytes(new Uint8Array(await file.arrayBuffer())) })));
  const ok = read.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (files.length > 0 && ok.length === 0) throw new Error("Those files could not be read.");
  return ok;
}

interface DropzoneProps {
  onFiles: (files: File[]) => void;
  onMarkup: (markup: string) => void;
  onSample: (sample: Sample) => void;
  onAllSamples: () => void;
  className?: string;
}

export function Dropzone({ onFiles, onMarkup, onSample, onAllSamples, className }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [markup, setMarkup] = useState("");

  return (
    <div className={cn("grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]", className)}>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          const files = Array.from(event.dataTransfer.files);
          if (files.length > 0) onFiles(files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-card px-6 py-12 text-center transition-colors",
          over ? "border-brand bg-brand-soft/60" : "border-border hover:border-brand/50",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length > 0) onFiles(files);
          }}
        />
        <div className="flex size-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
          <Shapes className="size-7" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-xl font-semibold tracking-tight">Drop SVG files here</h2>
        <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
          One file or a whole folder&apos;s worth. You can also paste markup or a copied file anywhere on this page with <kbd className="rounded border bg-muted px-1 font-mono text-xs">Ctrl</kbd>{" "}
          <kbd className="rounded border bg-muted px-1 font-mono text-xs">V</kbd>.
        </p>
        <Button className="mt-5 bg-brand text-brand-foreground hover:bg-brand/90" size="lg" onClick={() => inputRef.current?.click()}>
          <FolderOpen /> Choose SVG files
        </Button>
        <div className="mt-8 w-full max-w-md">
          <div className="text-xs font-medium tracking-wider text-muted-foreground uppercase">Or try a sample</div>
          <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
            {SAMPLES.map((sample) => (
              <Button key={sample.name} variant="outline" size="sm" title={sample.hint} onClick={() => onSample(sample)}>
                {sample.label}
              </Button>
            ))}
            <Button variant="ghost" size="sm" onClick={onAllSamples}>
              Load all four
            </Button>
          </div>
        </div>
      </div>

      <form
        className="flex min-h-64 flex-col rounded-2xl border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (markup.trim() !== "") {
            onMarkup(markup);
            setMarkup("");
          }
        }}
      >
        <label htmlFor="paste-markup" className="flex items-center gap-2 text-sm font-medium">
          <ClipboardPaste className="size-4 text-brand" aria-hidden="true" /> Paste SVG markup
        </label>
        <textarea
          id="paste-markup"
          dir="ltr"
          translate="no"
          value={markup}
          onChange={(event) => setMarkup(event.target.value)}
          spellCheck={false}
          placeholder={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">\n  …\n</svg>'}
          className="code-layer mt-3 min-h-40 flex-1 resize-none rounded-lg border bg-background p-3 outline-none placeholder:text-muted-foreground/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <Button type="submit" variant="outline" className="mt-3 self-end" disabled={markup.trim() === ""}>
          Open pasted markup
        </Button>
      </form>
    </div>
  );
}
