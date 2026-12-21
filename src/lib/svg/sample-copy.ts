import { t } from "@/i18n";

// Only for the bundled, unedited SVGs. Keep paths, IDs, scripts and CSS intact.
// Replace the specific human-readable XML fields without reserialising the SVG.
export function sampleCopy(template: string, lang: string): string {
  if (lang === "en") return template;
  const escaped = (key: string) => t(key)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
  const direction = lang === "ar" || lang === "ur" ? ' direction="rtl"' : "";
  return template
    .replace(/<!-- ([^\n]*?) -->/g, (_, key) => `<!-- ${escaped(key).replaceAll("--", "—")} -->`)
    .replace(/inkscape:label="([^"]+)"/g, (_, key) => `inkscape:label="${escaped(key)}"`)
    .replace(/(<(?:title|dc:title|desc|text)\b[^>]*)(>)([^<]+)(<\/)/g, (_, tag, end, key, close) =>
      tag + (tag.startsWith("<text") ? direction : "") + end + escaped(key) + close);
}
