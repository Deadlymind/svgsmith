import type { Metadata } from "next";
import { inked, rhinoceros, smithy, START, whatEachStepTook } from "@/components/home/data";
import { Hero } from "@/components/home/hero";
import { Outputs } from "@/components/home/outputs";
import { IconSet } from "@/components/home/set";
import { Stairs } from "@/components/home/stairs";
import { Unsafe } from "@/components/home/unsafe";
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
  const set = smithy();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Hero sample={rhinoceros()} start={START} />
      <Stairs {...whatEachStepTook()} />
      <IconSet set={set} />
      <Outputs icons={inked(set.after)} />
      <Unsafe />
    </>
  );
}
