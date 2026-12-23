"use client";
import type { CSSProperties } from "react";
import { plural, t } from "@/i18n";
import { amount } from "@/lib/format";
import { DEFAULT_SETTINGS, PLUGINS } from "@/lib/svg/plugins";
import { stepName } from "@/lib/svg/step-names";
import { useLocale } from "@/use-locale";
import type { Taken } from "./data";

/** A step that takes less than this share is too short to be seen and joins the others at the end. */
const slight = 0.005;

/** The weight of the rhinoceros after every step of the optimiser. Together the bars make a staircase. */
export function Stairs({ steps, before, after }: Taken) {
  useLocale();
  const large = steps.filter(({ saved }) => Math.abs(saved) >= before * slight);
  const small = steps.filter(({ saved }) => Math.abs(saved) < before * slight);
  const share = (bytes: number) => `${((bytes / before) * 100).toFixed(2)}%`;
  const bars = large.map(({ id, saved }, index) => {
    const from = large.slice(0, index).reduce((left, step) => left - step.saved, before);
    return { id, name: t(stepName(id)), saved, from, to: from - saved };
  });
  const rest = bars.at(-1)?.to ?? before;
  if (small.length) bars.push({ id: "small", name: plural(small.length, "{count} smaller step", "{count} smaller steps"), saved: rest - after, from: rest, to: after });
  const idle = PLUGINS.filter(({ id }) => DEFAULT_SETTINGS.plugins[id] && !steps.some((step) => step.id === id)).length;
  return (
    <section className="stairs" aria-labelledby="stairs-title">
      <h2 id="stairs-title">What each step took off</h2>
      <p className="stairs-text">The rhinoceros on its way through SVGO, weighed after every step. The orange end of each bar is what that step struck off.</p>
      <ol>
        <li className="stairs-end" style={{ "--from": "100%", "--to": "100%" } as CSSProperties}>
          <span>As exported</span>
          <strong>{amount(before)}</strong>
        </li>
        {bars.map(({ id, name, saved, from, to }) => (
          <li key={id} style={{ "--from": share(from), "--to": share(to) } as CSSProperties}>
            <span>{name}</span>
            <strong>{`−${amount(saved)}`}</strong>
          </li>
        ))}
        <li className="stairs-end" style={{ "--from": share(after), "--to": share(after) } as CSSProperties}>
          <span>What is left</span>
          <strong>{amount(after)}</strong>
        </li>
      </ol>
      <p className="stairs-rest">{t("{count} further steps found nothing to do in this drawing. In the optimiser every step has a switch, and shows what it saves in your file.", { count: idle })}</p>
    </section>
  );
}
