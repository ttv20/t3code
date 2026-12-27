import { readSystemLocales } from "./i18n/systemLocales";
import { useAtomValue } from "@effect/atom-react";
import {
  createUiTranslator,
  resolveUiDirection,
  resolveUiLocale,
} from "@t3tools/client-runtime/i18n";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useMemo, type ReactNode } from "react";
import { View } from "react-native";
import { UiLanguageContext } from "./i18n";
import { mobilePreferencesAtom } from "./state/preferences";

export function UiLanguageProvider({ children }: { children: ReactNode }) {
  const preferences = useAtomValue(mobilePreferencesAtom);
  const stored = AsyncResult.isSuccess(preferences) ? preferences.value : null;
  const locale = resolveUiLocale(stored?.interfaceLanguage ?? "system", readSystemLocales());
  const direction = resolveUiDirection(locale, stored?.interfaceDirection ?? "auto");
  const value = useMemo(
    () => ({ locale, direction, t: createUiTranslator(locale) }),
    [locale, direction],
  );

  // Yoga inherits this direction. Avoid forceRTL, which needs a native app restart.
  return (
    <UiLanguageContext value={value}>
      <View style={{ flex: 1, direction }}>{children}</View>
    </UiLanguageContext>
  );
}
