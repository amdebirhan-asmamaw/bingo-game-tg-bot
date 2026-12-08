import { defineRouting } from "next-intl/routing";

const LOCALES = ["en", "am", "om", "ti"] as const;
type SupportedLocale = (typeof LOCALES)[number];

/**
 * The language a first visit (no locale in the URL, no saved preference) opens in.
 * Set with NEXT_PUBLIC_DEFAULT_LOCALE (en | am | om | ti); anything else falls back to Amharic.
 */
export function resolveDefaultLocale(value: string | undefined): SupportedLocale {
  const candidate = (value ?? "").trim().toLowerCase();
  return (LOCALES as readonly string[]).includes(candidate) ? (candidate as SupportedLocale) : "am";
}

export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: resolveDefaultLocale(process.env.NEXT_PUBLIC_DEFAULT_LOCALE),
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];
