"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { Locale, translations } from "./translations";
import { appConfig } from "@/config/app-config";

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: keyof (typeof translations)["en"]) => string;
}

const I18nContext = createContext<I18nContextType>({
  locale: "am",
  setLocale: () => {},
  t: (key) => key,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(appConfig.defaultLocale as Locale);

  useEffect(() => {
    const saved = localStorage.getItem("fb_locale") as Locale;
    if (saved && (saved === "en" || saved === "am" || saved === "om" || saved === "ti")) {
      setLocaleState(saved);
    }
  }, []);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem("fb_locale", newLocale);
  };

  const t = (key: keyof (typeof translations)["en"]): string => {
    return translations[locale]?.[key] || translations["en"]?.[key] || key;
  };

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
