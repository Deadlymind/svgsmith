import type { Metadata } from "next";
import { Suspense } from "react";
import { Workspace } from "@/components/tool/workspace";

export const metadata: Metadata = {
  title: "Optimise, compare and convert SVG",
  description:
    "Drop in SVG files and optimise them with SVGO in your browser. Compare before and after, edit the code live, and export PNG, React components, CSS and data URIs.",
  alternates: { canonical: "/optimize/" },
};

export default function OptimizePage() {
  return (
    <Suspense>
      <Workspace />
    </Suspense>
  );
}
