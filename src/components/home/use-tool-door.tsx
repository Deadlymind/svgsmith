"use client";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect } from "react";
import { t } from "@/i18n";
import { isWriting, useIntake } from "@/kit";
import { ACCEPT, readFiles, sendToTool, type Waiting } from "@/lib/svg/incoming";
import { looksLikeSvg, normalizeInput } from "@/lib/svg/parse";

/** Opens the tool with files in its hands. */
export function useOpenTool(): (waiting: Waiting) => void {
  const router = useRouter();
  return useCallback(
    (waiting) => {
      sendToTool(waiting);
      router.push("/optimize/");
    },
    [router],
  );
}

/** Takes files, or pasted markup, anywhere on the page. To be used once. */
export function useToolDoor(): { pick: () => void; field: ReactNode; open: (waiting: Waiting) => void } {
  const open = useOpenTool();
  const { pick, field } = useIntake({
    accept: ACCEPT,
    multiple: true,
    dropText: t("Drop to add your SVG files"),
    onFiles: (files) => void readFiles(files).then((read) => open({ files: read.files, read })),
  });
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || event.clipboardData?.files.length || isWriting(event.target)) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!looksLikeSvg(text)) return;
      event.preventDefault();
      open({ files: [{ name: "pasted.svg", text: normalizeInput(text) }] });
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [open]);
  return { pick, field, open };
}
