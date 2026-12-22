import { appManifest } from "@/kit/manifest";
import { siteConfig } from "@/lib/site";

export const dynamic = "force-static";
export default function manifest() {
  return appManifest("svgsmith", {
    description: siteConfig.description,
    themeColor: "#dce9e6",
    backgroundColor: "#dce9e6",
    shortcuts: [
      { name: "Optimise an SVG", url: "/optimize/" },
      { name: "Common questions", url: "/faq/" },
    ],
  });
}
