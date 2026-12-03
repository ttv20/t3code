import { getNativeLocales } from "gt-react-native";
import { I18nManager } from "react-native";

export function readSystemLocales(): ReadonlyArray<string> {
  const preferred = getNativeLocales();
  if (preferred.length > 0) return preferred;
  return [
    I18nManager.getConstants().localeIdentifier ??
      new Intl.DateTimeFormat().resolvedOptions().locale,
  ];
}
