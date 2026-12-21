"use client";

import { t, plural } from "@/i18n";
import { useLocale } from "@/use-locale";

import { useId } from "react";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_SETTINGS, matchingPreset, PLUGINS, type PluginGroup, PRESETS, type Settings } from "@/lib/svg/plugins";
import { cn } from "@/lib/utils";
import type { SettingsUpdater } from "./use-settings";

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-[13px] leading-snug font-medium">
          {label}
        </Label>
        {hint && (
          <p id={`${id}-hint`} className="mt-0.5 text-xs leading-snug text-muted-foreground [font-variant-ligatures:none]">
            {hint}
          </p>
        )}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-describedby={hint ? `${id}-hint` : undefined} className="mt-0.5 data-checked:bg-brand" />
    </div>
  );
}

const GROUPS: { id: PluginGroup; title: string; blurb: string }[] = [
  { id: "document", title: "Keep or remove", blurb: "What stays in the file: viewBox, size, IDs, title, comments and metadata." },
  { id: "safe", title: "Safe clean-up", blurb: "Tidies the markup without redrawing anything. These do not change how the image looks." },
  { id: "aggressive", title: "Aggressive", blurb: "Rewrites shapes, paths and structure. Biggest savings, and the place to look when the picture changes." },
];

export function OptimizePanel({ settings, onChange }: { settings: Settings; onChange: SettingsUpdater }) {
  useLocale();
  const preset = matchingPreset(settings);
  const precisionId = useId();
  const setPlugin = (id: string, value: boolean) => onChange((s) => ({ ...s, plugins: { ...s.plugins, [id]: value } }));
  const setGroup = (group: PluginGroup, value: boolean) =>
    onChange((s) => ({ ...s, plugins: { ...s.plugins, ...Object.fromEntries(PLUGINS.filter((p) => p.group === group).map((p) => [p.id, value])) } }));

  return (
    <div className="space-y-5">
      <section aria-labelledby="preset-heading">
        <h3 id="preset-heading" className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Preset
        </h3>
        <div className="mt-2 grid grid-cols-3 gap-1.5" role="radiogroup" aria-labelledby="preset-heading">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={preset === p.id}
              title={p.hint}
              onClick={() => onChange((s) => ({ ...p.settings, sanitize: s.sanitize, pretty: s.pretty }))}
              className={cn(
                "rounded-lg border px-2 py-2 text-[13px] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                preset === p.id ? "border-brand bg-brand-soft text-foreground" : "bg-card text-muted-foreground hover:border-brand/50 hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs leading-snug text-muted-foreground">
          {preset ? PRESETS.find((p) => p.id === preset)!.hint : "Custom: you have changed individual options."}
        </p>
      </section>

      <section className="rounded-xl border border-brand/30 bg-brand-soft/50 px-3 py-1.5">
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-2 size-4 shrink-0 text-brand" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <ToggleRow
              label="Strip scripts and external references"
              hint="Removes <script>, event handlers, remote images, external <use> targets and CSS imports from the output."
              checked={settings.sanitize}
              onChange={(sanitize) => onChange((s) => ({ ...s, sanitize }))}
            />
          </div>
        </div>
      </section>

      <section>
        <div className="flex items-baseline justify-between">
          <Label htmlFor={precisionId} className="text-[13px] font-medium">
            Number precision
          </Label>
          <span translate="no" className="tabular text-end text-[13px] text-muted-foreground">
            {plural(settings.precision, "{count} decimal", "{count} decimals")}
          </span>
        </div>
        <Slider
          id={precisionId}
          className="mt-3"
          min={0}
          max={8}
          step={1}
          value={[settings.precision]}
          onValueChange={([precision]) => onChange((s) => ({ ...s, precision }))}
          aria-label="Number precision in decimals"
        />
        <p className="mt-2 text-xs leading-snug text-muted-foreground">
          Fewer decimals make a smaller file. Small icons start to distort below 2; large artwork often survives 1.
        </p>
        <div className="mt-2 divide-y">
          <ToggleRow
            label="Multipass"
            hint="Repeats the optimisation until the file stops shrinking."
            checked={settings.multipass}
            onChange={(multipass) => onChange((s) => ({ ...s, multipass }))}
          />
          <ToggleRow
            label="Prettify output"
            hint="Indents the markup so it is easy to read. Off writes a single minified line."
            checked={settings.pretty}
            onChange={(pretty) => onChange((s) => ({ ...s, pretty }))}
          />
        </div>
      </section>

      <Accordion type="multiple" defaultValue={["document"]} className="rounded-xl border">
        {GROUPS.map((group) => {
          const plugins = PLUGINS.filter((p) => p.group === group.id);
          const on = plugins.filter((p) => settings.plugins[p.id]).length;
          return (
            <AccordionItem key={group.id} value={group.id} className="px-3">
              <AccordionTrigger className="py-3 text-[13px] hover:no-underline">
                <span className="flex flex-1 items-center justify-between gap-2 pr-2">
                  <span className="font-semibold">{group.title}</span>
                  <span translate="no" className="tabular text-end text-xs font-normal text-muted-foreground">
                    {t("{on} of {total} on", { on, total: plugins.length })}
                  </span>
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-3">
                <p className="text-xs leading-snug text-muted-foreground">{group.blurb}</p>
                <div className="mt-2 flex gap-1.5">
                  <Button variant="outline" size="xs" onClick={() => setGroup(group.id, true)}>
                    All on
                  </Button>
                  <Button variant="outline" size="xs" onClick={() => setGroup(group.id, false)}>
                    All off
                  </Button>
                </div>
                <div className="mt-2 divide-y">
                  {plugins.map((p) => (
                    <ToggleRow key={p.id} label={p.label} hint={p.hint} checked={Boolean(settings.plugins[p.id])} onChange={(value) => setPlugin(p.id, value)} />
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>

      <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onChange(DEFAULT_SETTINGS)}>
        <RotateCcw /> Reset all settings
      </Button>
    </div>
  );
}
