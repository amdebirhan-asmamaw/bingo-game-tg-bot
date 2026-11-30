"use client";

import { useCallback } from "react";
import { useLocale } from "next-intl";
import { safeStorage } from "@/lib/storage/safe-storage";
import { usePathname, useRouter } from "./navigation";
import type { Locale } from "./routing";

/** Remembers that the player picked a language (so auto-detection won't override it). */
export const LOCALE_SELECTED_KEY = "fb_locale_selected";

/** Switch the app language and remember the choice; same route, new locale. */
export function useSwitchLocale(): (next: Locale) => void {
  const router = useRouter();
  const pathname = usePathname();
  const current = useLocale();
  return useCallback(
    (next: Locale) => {
      safeStorage.set(LOCALE_SELECTED_KEY, next);
      if (next !== current) router.replace(pathname, { locale: next });
    },
    [router, pathname, current],
  );
}
