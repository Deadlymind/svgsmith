"use client";
import { useEffect, useState } from "react";
import { plural, t } from "@/i18n";
import { asideOf, earlyOf, readKey, removeKeys, toast, writeKeys } from "@/kit";
import { DRAFT, type Item, type Work } from "@/components/tool/use-work";
import { amount } from "@/lib/format";
import { useLocale } from "@/use-locale";

type Kept = { at: number; value: Work };
const places = [DRAFT, asideOf(DRAFT), earlyOf(DRAFT)];

/** Looks into the storage of this very browser and says what lies there. */
export function KeptWork() {
  const language = useLocale();
  const [kept, setKept] = useState<(Kept | undefined)[] | null | "refused">(null);
  useEffect(() => {
    let live = true;
    Promise.all(places.map((place) => readKey<Kept>(place))).then(
      (found) => live && setKept(found),
      () => live && setKept("refused"),
    );
    return () => {
      live = false;
    };
  }, []);
  const found = Array.isArray(kept) ? kept.filter((one) => one !== undefined) : [];
  // Two versions of the work often have files in common.
  const items: Item[] = [...new Map(found.flatMap(({ value }) => value?.items ?? []).map((item) => [`${item.name}\n${item.source}`, item])).values()];
  const size = new Blob(items.map(({ source }) => source)).size;
  const last = Math.max(...found.map(({ at }) => at));

  const clear = async () => {
    if (!Array.isArray(kept)) return;
    try {
      await removeKeys(places);
      setKept([]);
      toast.success(t("Cleared the saved work"), {
        id: "cleared",
        action: {
          label: t("Undo"),
          onClick: () => {
            const back = places.flatMap((place, index) => (kept[index] ? [[place, kept[index]] as const] : []));
            void writeKeys(back).then(() => setKept(kept));
          },
        },
      });
    } catch {
      toast.error(t("The saved work could not be cleared."), { description: t("Clear the site data in the settings of your browser instead.") });
    }
  };
  return (
    <div className="kept">
      <p role="status">
        {kept === null
          ? t("Looking into the storage of this browser…")
          : kept === "refused"
            ? t("This browser does not let the page keep anything.")
            : items.length
              ? plural(items.length, "{count} file with {bytes} bytes, last changed on {date}", "{count} files with {bytes} bytes, last changed on {date}", {
                  bytes: amount(size),
                  date: new Date(last).toLocaleString(language, { dateStyle: "long", timeStyle: "short" }),
                })
              : t("No files at the moment")}
      </p>
      {items.length ? (
        <ul translate="no" data-user-content="">
          {items.slice(0, 6).map(({ id, name }) => (
            <li key={id}>{name}</li>
          ))}
          {items.length > 6 ? <li>…</li> : null}
        </ul>
      ) : null}
      <button type="button" className="button" disabled={!items.length} onClick={() => void clear()}>
        Clear saved work
      </button>
    </div>
  );
}
