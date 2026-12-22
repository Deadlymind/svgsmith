import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <section>
      <h1>Page not found</h1>
      <Link href="/">Home</Link>
    </section>
  );
}
