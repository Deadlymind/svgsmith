"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderOpen, Shapes } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setPending } from "@/lib/pending";
import { decodeSvgBytes } from "@/lib/svg/parse";
import { cn } from "@/lib/utils";

/** The landing page drop area. It reads the files and hands them to the tool on the next page. */
export function HeroDropzone() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const open = async (files: File[]) => {
    if (files.length === 0) return;
    try {
      // One unreadable item (a folder dropped with the files) must not throw the readable ones away.
      const read = await Promise.allSettled(files.map(async (file) => ({ name: file.name || "untitled.svg", text: decodeSvgBytes(new Uint8Array(await file.arrayBuffer())) })));
      const ok = read.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      if (ok.length === 0) throw new Error("unreadable");
      setPending(ok);
      router.push("/optimize/");
    } catch {
      toast.error("Those files could not be read.");
    }
  };

  return (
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
        void open(Array.from(event.dataTransfer.files));
      }}
      className={cn(
        "flex flex-col items-center rounded-2xl border-2 border-dashed bg-card/80 px-6 py-8 text-center backdrop-blur-sm transition-colors",
        over ? "border-brand bg-brand-soft/70" : "border-border hover:border-brand/50",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".svg,image/svg+xml"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          void open(files);
        }}
      />
      <div className="flex size-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
        <Shapes className="size-6" aria-hidden="true" />
      </div>
      <div className="mt-3 font-heading text-lg font-semibold">Drop SVG files here</div>
      <p className="mt-1 text-sm text-muted-foreground">They open in the optimiser. Nothing is uploaded.</p>
      <Button className="mt-4 bg-brand text-brand-foreground hover:bg-brand/90" onClick={() => inputRef.current?.click()}>
        <FolderOpen /> Choose files
      </Button>
    </div>
  );
}
