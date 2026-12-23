import type { Metadata } from "next";
import { firstDrawing } from "@/components/tool/first";
import { Tool } from "@/components/tool/tool";
import { share, siteConfig } from "@/lib/site";

const title = "SVG optimiser";
const description = "Optimise SVG files in your browser: drag their points, see what every step saves, compare pixels, join icons into a sprite and export to PNG, React, Vue, Svelte, Android and CSS.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/optimize/" },
  openGraph: { ...share, title: `${title} · ${siteConfig.name}`, description, url: "/optimize/" },
};

export default async function Page() {
  return <Tool first={await firstDrawing(8)} />;
}
