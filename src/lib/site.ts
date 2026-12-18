export const siteConfig = {
  name: "SVGSmith",
  tagline: "Free SVG optimizer, viewer and converter",
  description:
    "Optimise SVG files with SVGO, compare before and after, edit the code live, and convert to PNG, JPEG, WebP, React components, CSS and data URIs. Free, with batch ZIP export. Everything runs in your browser, so your files never leave your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  keywords: [
    "svg optimizer",
    "svgo online",
    "minify svg",
    "compress svg",
    "svg to png",
    "svg to react component",
    "svg to jsx",
    "svg to data uri",
    "svg to css background",
    "svg viewer",
    "svg editor online",
    "remove scripts from svg",
  ],
};

export const navLinks = [
  { href: "/#features", label: "Features" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];
