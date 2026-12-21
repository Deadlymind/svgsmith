"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { Direction } from "radix-ui";
import type { ComponentProps } from "react";
import { rtl } from "@/i18n";
import { useLocale } from "@/use-locale";

export function ThemeProvider(props: ComponentProps<typeof NextThemesProvider>) {
  useLocale();
  return (
    <Direction.Provider dir={rtl() ? "rtl" : "ltr"}>
      <NextThemesProvider {...props} />
    </Direction.Provider>
  );
}
