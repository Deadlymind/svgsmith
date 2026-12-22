import type { Metadata } from "next";
import { changeText } from "@/lib/format";
import { faq } from "@/lib/faq";
import { share } from "@/lib/site";
import { roundings, weighSamples } from "./proof";
import { Rounding, Weights } from "./proofs";
import "./faq.css";

const description = "Everything you need to know about optimising, checking and converting SVG files with SVGSmith.";

export const metadata: Metadata = {
  title: "FAQ",
  description,
  alternates: { canonical: "/faq/" },
  openGraph: { ...share, title: "FAQ · SVGSmith", description, url: "/faq/" },
};

export default function Faq() {
  const weights = weighSamples();
  const changes = weights.map(({ label, before, after }) => `${label} ${changeText(before, after)}`).join(", ");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.flatMap(({ questions }) =>
      questions.map(({ q, a, proof }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: proof === "weights" ? `${a} ${changes}.` : a } })),
    ),
  };
  return (
    <div className="faq">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replaceAll("<", "\\u003c") }} />
      <div className="faq-side">
        <h1>Questions and answers</h1>
        <nav aria-label="Questions">
          <ul>
            {faq.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`}>{title}</a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="faq-list">
        {faq.map(({ id, title, questions }) => (
          <section key={id} id={id} aria-labelledby={`${id}-title`}>
            <h2 id={`${id}-title`}>{title}</h2>
            {questions.map((one) => (
              <article key={one.id} id={one.id}>
                <h3>{one.q}</h3>
                <p>{one.a}</p>
                {one.proof === "weights" ? <Weights rows={weights} /> : one.proof === "rounding" ? <Rounding pictures={roundings()} /> : null}
              </article>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
