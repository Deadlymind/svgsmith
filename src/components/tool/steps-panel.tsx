"use client";
import { Feather, RotateCcw } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { difference } from "@/components/parts/use-difference";
import { amount } from "@/lib/format";
import { inBackground } from "@/lib/svg/background";
import type { Step } from "@/lib/svg/optimize";
import { DEFAULT_SETTINGS, matchingPreset, PLUGIN_BY_ID, PLUGINS, PRESETS, type Settings } from "@/lib/svg/plugins";
import { looksSame } from "@/lib/svg/raster";
import { stepName } from "@/lib/svg/step-names";
import type { Reason } from "@/lib/svg/traits";
import { findLightest } from "./use-stops";
import type { Desk } from "./use-work";

/** Steps of the measurement that belong to other switches than those of the plugins. */
const isOn = (id: string, settings: Settings): boolean => (id === "clean" ? settings.sanitize : id === "pretty" ? settings.pretty : id === "blanks" ? !settings.pretty : Boolean(settings.plugins[id]));
const HINTS: Record<string, string> = {
  clean: "Removes <script>, event handlers, remote images, external <use> targets and CSS imports from the output.",
  blanks: "Everything goes on one line. Text keeps the spaces it needs.",
  pretty: "Indents the markup so it is easy to read. Off writes a single minified line.",
};
const hintOf = (id: string) => HINTS[id] ?? PLUGIN_BY_ID.get(id)?.hint ?? "";

/** Why a step is left out for the file on the bench. */
const REASONS: Record<Reason, string> = {
  moving: "The drawing is animated, and these steps look at its first moment only.",
  rules: "The style sheet names or counts shapes, or reacts to the screen. These steps would change what its rules reach.",
  library: "This file keeps symbols for other pages. These steps would delete what looks unused.",
  parts: "Other parts of the drawing rely on what these steps would change.",
};
const reasons = Object.keys(REASONS) as Reason[];

/** "−1,110", or "+612" for a step that makes the file longer. */
const signed = (saved: number) => (saved > 0 ? `−${amount(saved)}` : saved < 0 ? `+${amount(-saved)}` : "0");

type Memory = { of: string; order: string[]; saved: Record<string, number> };
/** What each step took off the last time it was on. The rows stay in their places while one of them is switched off. */
function remember(memory: Memory, of: string, steps: readonly Step[]): Memory {
  const fresh = steps.filter(({ saved }) => saved !== 0);
  if (memory.of !== of) {
    const order = [...fresh].sort((a, b) => Math.abs(b.saved) - Math.abs(a.saved)).map(({ id }) => id);
    return { of, order, saved: Object.fromEntries(fresh.map(({ id, saved }) => [id, saved])) };
  }
  if (fresh.every(({ id, saved }) => memory.saved[id] === saved)) return memory;
  return { of, order: [...memory.order, ...fresh.map(({ id }) => id).filter((id) => !memory.order.includes(id))], saved: { ...memory.saved, ...Object.fromEntries(fresh.map(({ id, saved }) => [id, saved])) } };
}

type Trial = { saved: number; changes: boolean };

type Props = {
  desk: Desk;
  /** Those of the file on the bench, or added up over all files. */
  steps: readonly Step[];
  /** Steps that are switched on, but would break the file on the bench. */
  left: readonly (readonly [id: string, reason: Reason])[];
  /** Decimals that are kept on top of the chosen ones, because the drawing is tiny inside. */
  finer: number;
  /** Files are open, whether they are done or not. */
  open: boolean;
  /** What the steps belong to: another file is measured afresh. */
  of: string;
  /** The weight of the result, to compare switched-off steps with. */
  weight: number;
  sources: readonly string[];
  /** The weight still belongs to the settings of a moment ago. */
  waiting: boolean;
};

/** What a search or a trial was begun with. Its answer says nothing about anything else. */
type About = { settings: Settings; sources: readonly string[] };
const alike = (one: About, two: About): boolean => one.settings === two.settings && one.sources.length === two.sources.length && one.sources.every((source, index) => source === two.sources[index]);

export function StepsPanel({ desk, steps, left, finer, open, of, weight, sources, waiting }: Props) {
  const { settings } = desk.work;
  const [memory, setMemory] = useState<Memory>(() => remember({ of: "", order: [], saved: {} }, of, steps));
  const next = remember(memory, of, steps);
  if (next !== memory) setMemory(next);
  const [explain, setExplain] = useState(false);
  const [search, setSearch] = useState<number | null>(null);
  const [trial, setTrial] = useState<(About & { busy: boolean; found: Record<string, Trial> }) | null>(null);
  /** What is on the bench at the moment. Null once the panel is gone. */
  const now = useRef<About | null>(null);
  useEffect(() => {
    now.current = { settings, sources };
  });
  useEffect(
    () => () => {
      now.current = null;
    },
    [],
  );

  const turn = (id: string, on: boolean) => {
    if (id === "clean") desk.set({ sanitize: on });
    else if (id === "pretty") desk.set({ pretty: on });
    else if (id === "blanks") desk.set({ pretty: !on });
    else turnAll([id], on);
  };
  const turnAll = (ids: readonly string[], on: boolean) => desk.set(({ plugins }) => ({ plugins: { ...plugins, ...Object.fromEntries(ids.map((id) => [id, on])) } }));

  const worked = next.order;
  const kept = new Map(left);
  const harmful = PLUGINS.filter(({ id }) => settings.plugins[id] && kept.has(id) && !worked.includes(id));
  const idle = PLUGINS.filter(({ id }) => settings.plugins[id] && !kept.has(id) && !worked.includes(id));
  const off = PLUGINS.filter(({ id }) => !settings.plugins[id] && !worked.includes(id));
  const most = Math.max(1, ...worked.map((id) => Math.abs(next.saved[id])));
  const savings = Object.fromEntries(steps.map(({ id, saved }) => [id, saved]));
  const preset = matchingPreset(settings);
  const usual = preset === "default" && settings.sanitize && !settings.pretty;
  const about = { settings, sources };
  const wanted = () => now.current !== null && alike(now.current, about);
  const tried = trial && alike(trial, about) ? trial : null;

  const lightest = async () => {
    setSearch(0);
    const found = await findLightest(sources, settings, wanted, setSearch);
    setSearch(null);
    // Whoever changed something in the meantime has decided otherwise.
    if (!wanted()) return;
    if (found === null) {
      toast(t("Even with 8 decimals some pixels change. A step other than the rounding does that."));
      return;
    }
    desk.set({ precision: found });
    toast.success(plural(found, "{count} decimal is enough: no pixel changes visibly.", "{count} decimals are enough: no pixel changes visibly."), found === settings.precision ? undefined : { action: { label: t("Undo"), onClick: desk.history.undo } });
  };
  const tryOut = async () => {
    const found: Record<string, Trial> = {};
    // Only what this search began is changed by it. There may be a newer one by then.
    const tell = (busy: boolean) => setTrial((last) => (last && alike(last, about) ? { ...about, busy, found: { ...found } } : last));
    setTrial({ ...about, busy: true, found });
    for (const { id } of off) {
      let [bytes, changes] = [0, false];
      for (const source of sources) {
        const outcome = await inBackground(source, { ...settings, plugins: { ...settings.plugins, [id]: true } }, wanted);
        // Broken off, and forgotten: whoever comes back to these settings can begin again.
        if (!wanted()) return setTrial((last) => (last && alike(last, about) ? null : last));
        if (outcome?.status !== "ok") continue;
        bytes += outcome.after.raw;
        const diff = await difference(source, outcome.output);
        if (diff && !looksSame(diff)) changes = true;
      }
      found[id] = { saved: weight - bytes, changes };
      tell(true);
    }
    tell(false);
  };

  const row = (id: string, value: string | null, share: number, more?: string) => {
    const on = isOn(id, settings);
    return (
      <li key={id} style={{ "--share": share } as CSSProperties} data-off={!on || undefined}>
        <label className="switch" title={explain ? undefined : t(hintOf(id))}>
          <input type="checkbox" role="switch" checked={on} onChange={(event) => turn(id, event.currentTarget.checked)} />
          <span>{t(stepName(id))}</span>
          {explain ? <small>{t(hintOf(id))}</small> : null}
          {more ? <small className="step-more">{more}</small> : null}
        </label>
        {value === null ? null : <b dir="ltr">{value}</b>}
      </li>
    );
  };

  return (
    <>
      <div className="panel-head">
        <h2>Steps</h2>
        <button type="button" className="icon-button" aria-label={t("Reset all settings")} title={usual ? t("All settings are at their usual values") : t("Reset all settings")} disabled={usual} onClick={() => desk.set({ ...DEFAULT_SETTINGS })}>
          <RotateCcw size={18} aria-hidden="true" />
        </button>
      </div>
      <fieldset className="field">
        <legend>Preset</legend>
        <div className="choice">
          {PRESETS.map(({ id, label, hint, settings: { precision, multipass, plugins } }) => (
            <label key={id} title={t(hint)}>
              <input type="radio" name="preset" checked={preset === id} onChange={() => desk.set({ precision, multipass, plugins })} />
              <span>{t(label)}</span>
            </label>
          ))}
        </div>
        <p className="note">{preset ? t(PRESETS.find(({ id }) => id === preset)?.hint ?? "") : t("Custom: you have changed individual options.")}</p>
      </fieldset>
      <button type="button" className="button small wide" title={t("The coarsest rounding at which no pixel changes visibly")} disabled={search !== null || !sources.length || waiting} aria-busy={search !== null} onClick={() => void lightest()}>
        <Feather size={17} aria-hidden="true" />
        {search === null ? t("Find the fewest decimals") : plural(search, "Trying {count} decimal…", "Trying {count} decimals…")}
      </button>
      {finer ? <p className="note">{plural(finer, "This drawing is tiny inside, so one more decimal is kept.", "This drawing is tiny inside, so {count} more decimals are kept.")}</p> : null}
      <div className="steps-title">
        <h3>What each step took off</h3>
        <button type="button" className="plain-button" onClick={() => setExplain((before) => !before)}>
          {explain ? t("Hide the explanations") : t("Explain the steps")}
        </button>
      </div>
      {worked.length ? (
        <ul className="steps-list">{worked.map((id) => row(id, isOn(id, settings) ? signed(savings[id] ?? 0) : t("off, was {bytes}", { bytes: signed(next.saved[id]) }), isOn(id, settings) ? Math.abs(savings[id] ?? 0) / most : 0))}</ul>
      ) : (
        <p className="note">{sources.length ? t("Nothing to take off: this file is as short as these steps can make it.") : open && waiting ? t("Optimising…") : t("Open a file to see what each step saves in it.")}</p>
      )}

      {harmful.length ? (
        <details className="steps-more">
          <summary>{plural(harmful.length, "{count} step is left out for this file", "{count} steps are left out for this file")}</summary>
          {reasons.map((reason) => {
            const mine = harmful.filter(({ id }) => kept.get(id) === reason);
            return mine.length ? (
              <div key={reason}>
                <p className="note">{t(REASONS[reason])}</p>
                <ul className="steps-list">{mine.map(({ id }) => row(id, null, 0))}</ul>
              </div>
            ) : null;
          })}
        </details>
      ) : null}
      {sources.length ? (
        <details className="steps-more">
          <summary>{plural(idle.length, "{count} step found nothing to do", "{count} steps found nothing to do")}</summary>
          <ul className="steps-list">{idle.map(({ id }) => row(id, null, 0))}</ul>
          {idle.length ? (
            <button type="button" className="button small" onClick={() => turnAll(idle.map(({ id }) => id), false)}>
              Switch all of these off
            </button>
          ) : null}
        </details>
      ) : null}
      <details className="steps-more">
        <summary>{plural(off.length, "{count} step is switched off", "{count} steps are switched off")}</summary>
        <p className="note">They can change how the file looks or works, so they wait for you.</p>
        {off.length && sources.length ? (
          <button type="button" className="button small" disabled={tried?.busy || waiting} aria-busy={tried?.busy} onClick={() => void tryOut()}>
            {tried?.busy ? t("Trying them one by one…") : t("Try what they would save")}
          </button>
        ) : null}
        <ul className="steps-list">
          {off.map(({ id }) => {
            const found = tried?.found[id];
            return row(id, found ? signed(found.saved) : null, 0, found?.changes ? t("The picture changes.") : undefined);
          })}
        </ul>
        {off.length ? (
          <button type="button" className="button small" onClick={() => turnAll(off.map(({ id }) => id), true)}>
            Switch all of these on
          </button>
        ) : null}
      </details>

      <section className="field">
        <h3>The whole file</h3>
        <div className="switches">
          <label className="switch">
            <input type="checkbox" role="switch" checked={settings.multipass} onChange={(event) => desk.set({ multipass: event.currentTarget.checked })} />
            <span>Multipass</span>
            <small>Repeats the optimisation until the file stops shrinking.</small>
          </label>
          <label className="switch">
            <input type="checkbox" role="switch" checked={settings.pretty} onChange={(event) => desk.set({ pretty: event.currentTarget.checked })} />
            <span>Prettify output</span>
            <small>{t(HINTS.pretty)}</small>
          </label>
          <label className="switch">
            <input type="checkbox" role="switch" checked={settings.sanitize} onChange={(event) => desk.set({ sanitize: event.currentTarget.checked })} />
            <span>Strip scripts and external references</span>
            <small>{t(HINTS.clean)}</small>
          </label>
        </div>
      </section>
    </>
  );
}
