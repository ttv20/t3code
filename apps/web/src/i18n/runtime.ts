import { getTranslationsSnapshot } from "gt-react";

import { getClientSettings, subscribeClientSettings } from "../hooks/useSettings";
import { initializeI18n } from "./initializeI18n";
import { DEFAULT_LOCALE, resolveWebLocaleSelection } from "./locales";
import { setActiveLocale } from "./messages";

export interface I18nSnapshot {
  readonly locale: string;
  readonly formattingLocale: string | undefined;
  readonly translations: Awaited<ReturnType<typeof getTranslationsSnapshot>>;
}

const listeners = new Set<() => void>();
let snapshot: I18nSnapshot = {
  locale: DEFAULT_LOCALE,
  formattingLocale: undefined,
  translations: {},
};
let requestedLocale: ReturnType<typeof resolveWebLocaleSelection> = {
  catalogLocale: DEFAULT_LOCALE,
  formattingLocale: undefined,
};

function activateLocale(locale: string, translations: I18nSnapshot["translations"]): void {
  if (requestedLocale.catalogLocale !== locale) return;
  const { formattingLocale } = requestedLocale;
  if (
    snapshot.locale === locale &&
    snapshot.formattingLocale === formattingLocale &&
    (snapshot.translations[locale] !== undefined || translations[locale] === undefined)
  )
    return;
  snapshot = { locale, formattingLocale, translations };
  setActiveLocale(locale, translations[locale]);
  for (const listener of listeners) listener();
}

function applyLanguageSetting(): void {
  // Not desktopBridge.getSystemLocale(): that is the regional/time locale, not the UI language.
  requestedLocale = resolveWebLocaleSelection(
    getClientSettings().interfaceLanguage,
    navigator.languages,
    window.desktopBridge?.getPreferredSystemLanguages?.(),
  );
  void whenLocaleReady();
}

export function startI18n(): void {
  initializeI18n();
  subscribeClientSettings(applyLanguageSetting);
  window.addEventListener("languagechange", applyLanguageSetting);
  applyLanguageSetting();
}

/**
 * Resolves once the requested locale's catalog is in GT's cache; immediate for English. GT's
 * provider then renders that locale without a fallback first, so the splash screen is replaced
 * by the app and the language, dates and call-time formatting switch together. A catalog that
 * fails to load still activates: GT renders English and warns.
 */
export function whenLocaleReady(): Promise<void> {
  const locale = requestedLocale.catalogLocale;
  return getTranslationsSnapshot(locale).then(
    (translations) => activateLocale(locale, translations),
    () => activateLocale(locale, {}),
  );
}

export function subscribeI18n(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getI18nSnapshot(): I18nSnapshot {
  return snapshot;
}

export function getFormattingLocale(): string | undefined {
  return snapshot.formattingLocale;
}
