import { resolveLocaleSelection } from "@t3tools/client-runtime/locales";
import "./intl-polyfills";
import { useAtomValue } from "@effect/atom-react";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { GTProvider, setLocale } from "gt-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";

import { mobilePreferencesAtom } from "../state/preferences";
import { FormattingLocaleContext } from "./formattingLocale";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "./locales";
import { readSystemLocales } from "./systemLocales";

export function useLanguagePreference(): string {
  const preferences = useAtomValue(mobilePreferencesAtom);
  return AsyncResult.isSuccess(preferences)
    ? (preferences.value.interfaceLanguage ?? "system")
    : "system";
}

/** Translates the screens inside it into the saved language; "system" follows the device. */
export function I18nProvider(props: { readonly children: ReactNode }) {
  const preferences = useAtomValue(mobilePreferencesAtom);
  const waiting = AsyncResult.isInitial(preferences);

  const { catalogLocale, formattingLocale } = resolveLocaleSelection(
    useLanguagePreference(),
    // The device languages, not GT's getLocale(): that answers with the language on screen.
    readSystemLocales(),
    SUPPORTED_LOCALES,
    DEFAULT_LOCALE,
  );
  const [displayedFormat, setDisplayedFormat] = useState<string>();
  const started = useRef(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- GT's native store can start with a different language from the saved T3 preference.
  useEffect(() => {
    if (waiting) return;
    let cancelled = false;
    async function activate() {
      let next = formattingLocale;
      try {
        await setLocale(catalogLocale);
      } catch (error) {
        if (cancelled) return;
        console.warn("Could not load language", catalogLocale, error);
        if (started.current) return;
        await setLocale(DEFAULT_LOCALE);
        next = DEFAULT_LOCALE;
      }
      if (cancelled) return;
      started.current = true;
      setDisplayedFormat(next);
    }
    void activate();
    return () => {
      cancelled = true;
    };
  }, [waiting, catalogLocale, formattingLocale]);

  if (displayedFormat === undefined) return <View className="flex-1 bg-screen" />;
  return (
    <GTProvider fallback={<View className="flex-1 bg-screen" />}>
      <FormattingLocaleContext value={displayedFormat}>{props.children}</FormattingLocaleContext>
    </GTProvider>
  );
}
