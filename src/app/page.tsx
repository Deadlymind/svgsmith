import type { Metadata } from "next";
import { rhinoceros } from "@/components/home/data";
import { Hero } from "@/components/home/hero";
import { siteConfig } from "@/lib/site";
import "@/components/home/home.css";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  applicationCategory: "DesignApplication",
  operatingSystem: "Any (web browser)",
  description: siteConfig.description,
  url: siteConfig.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Hero sample={rhinoceros()} />
    </>
  );
}
