import type { Metadata, Viewport } from "next";
import { Golos_Text, Reddit_Mono, Tektur } from "next/font/google";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell/shell";
import { DesignArrives } from "@/design/arrive";
import { Arrive } from "@/kit/Arrive";
import { share, siteConfig } from "@/lib/site";
import { LanguageRuntime } from "./language";
import "./globals.css";

// The width axis is needed: the figure for the weight gets wider as the file gets heavier.
const display = Tektur({ variable: "--font-display", subsets: ["latin"], axes: ["wdth"], display: "swap" });
const text = Golos_Text({ variable: "--font-text", subsets: ["latin"], display: "swap" });
const code = Reddit_Mono({ variable: "--font-code", subsets: ["latin"], display: "swap" });

const title = `${siteConfig.name} — ${siteConfig.tagline}`;
export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: title, template: `%s · ${siteConfig.name}` },
  description: siteConfig.description,
  keywords: siteConfig.keywords,
  applicationName: siteConfig.name,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { ...share, title, description: siteConfig.description, url: "/" },
  twitter: { card: "summary_large_image", title, description: siteConfig.description, images: ["/social/en.png"] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#dce9e6" },
    { media: "(prefers-color-scheme: dark)", color: "#0f2422" },
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${code.variable}`} suppressHydrationWarning>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <Shell>{children}</Shell>
        <LanguageRuntime />
      </body>
    </html>
  );
}
