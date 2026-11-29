import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en", "am", "om", "ti"] as const,
  defaultLocale: "am",
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];
