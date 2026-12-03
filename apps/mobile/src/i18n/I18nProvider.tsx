import "./intl-polyfills";
import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { registerUiTranslationCatalog } from "@t3tools/client-runtime/i18n";
import { resolveLocaleSelection } from "@t3tools/client-runtime/locales";
import { GTProvider, initializeGT, useLocale } from "gt-react-native";
import { useState, type ReactNode } from "react";
import { View } from "react-native";

import { mobilePreferencesAtom } from "../state/preferences";
import { FormattingLocaleContext } from "./formattingLocale";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "./locales";
import { readSystemLocales } from "./systemLocales";

// Committed catalogs, so forks and offline installs never reach GT's CDN. English is the source.
const CATALOGS: Readonly<Record<string, () => unknown>> = {
  he: () => require("./translations/he.json"),
  ar: () => require("./translations/ar.json"),
  fa: () => require("./translations/fa.json"),
  es: () => require("./translations/es.json"),
  zh: () => require("./translations/zh.json"),
  "pt-BR": () => require("./translations/pt-BR.json"),
  fr: () => require("./translations/fr.json"),
  de: () => require("./translations/de.json"),
  ja: () => require("./translations/ja.json"),
  ko: () => require("./translations/ko.json"),
  pl: () => require("./translations/pl.json"),
  ru: () => require("./translations/ru.json"),
  sv: () => require("./translations/sv.json"),
};

initializeGT({
  defaultLocale: DEFAULT_LOCALE,
  locales: [...SUPPORTED_LOCALES],
  loadTranslations: async (locale: string) => {
    const catalog = CATALOGS[locale]?.() ?? {};
    registerUiTranslationCatalog(locale, catalog);
    return catalog;
  },
});

export function useLanguagePreference(): string {
  const preferences = useAtomValue(mobilePreferencesAtom);
  return AsyncResult.isSuccess(preferences)
    ? (preferences.value.interfaceLanguage ?? "system")
    : "system";
}

/** Translates the screens inside it into the saved language; "system" follows the device. */
export function I18nProvider(props: { readonly children: ReactNode }) {
  const { catalogLocale, formattingLocale } = resolveLocaleSelection(
    useLanguagePreference(),
    // The device languages, not GT's getLocale(): that answers with the language on screen.
    readSystemLocales(),
    SUPPORTED_LOCALES,
    DEFAULT_LOCALE,
  );
  return (
    <GTProvider locale={catalogLocale} fallback={<View className="flex-1 bg-screen" />}>
      <DisplayedLocale catalogLocale={catalogLocale} formattingLocale={formattingLocale}>
        {props.children}
      </DisplayedLocale>
    </GTProvider>
  );
}

/**
 * GT keeps the current language on screen while another one's catalog loads, or when it fails to.
 * Dates follow the language on screen, not the one that was asked for.
 */
function DisplayedLocale(props: {
  readonly catalogLocale: string;
  readonly formattingLocale: string;
  readonly children: ReactNode;
}) {
  const displayedLocale = useLocale();
  const [formattingLocale, setFormattingLocale] = useState(props.formattingLocale);
  if (displayedLocale === props.catalogLocale && formattingLocale !== props.formattingLocale) {
    setFormattingLocale(props.formattingLocale);
  }
  return (
    <FormattingLocaleContext value={formattingLocale}>{props.children}</FormattingLocaleContext>
  );
}
