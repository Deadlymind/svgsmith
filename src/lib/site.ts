export const siteConfig = {
  name: "SVGSmith",
  tagline: "Free SVG optimizer, viewer and converter",
  description:
    "Optimise SVG files with SVGO, drag their points, see what every step saves, join icons into one sprite, and convert to PNG, JPEG, WebP, React, Vue, Svelte, Android and CSS. Free, and everything runs in your browser: your files never leave your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/svgsmith",
  loadout: "https://deadlymind.com/loadout",
  keywords: [
    "svg optimizer",
    "svgo online",
    "minify svg",
    "compress svg",
    "svg path editor",
    "svg node editor",
    "svg sprite generator",
    "svg to png",
    "svg to react component",
    "svg to vue component",
    "svg to svelte component",
    "svg to jsx",
    "svg to vector drawable",
    "svg to data uri",
    "svg to css background",
    "favicon generator from svg",
    "remove scripts from svg",
  ],
};

export const share = {
  type: "website" as const,
  siteName: siteConfig.name,
  images: [{ url: "/social/en.png", width: 1200, height: 630, alt: "SVGSmith — free SVG optimizer, viewer and converter" }],
};

/** Named in the header, and known to the command palette. */
export const pages = [
  { href: "/optimize/", title: "Optimiser" },
  { href: "/faq/", title: "FAQ" },
];
