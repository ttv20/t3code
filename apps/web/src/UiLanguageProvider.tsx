import { DirectionProvider } from "@base-ui/react/direction-provider";
import {
  createUiTranslator,
  resolveUiDirection,
  resolveUiLocale,
} from "@t3tools/client-runtime/i18n";
import { useLayoutEffect, type ReactNode } from "react";
import { useClientSettings } from "./hooks/useSettings";
import { showContextMenuFallback } from "./contextMenuFallback";
import { UiLanguageContext } from "./i18n";

/** Sets document direction too, so portals inherit the selected language and layout. */
export function UiLanguageProvider({ children }: { children: ReactNode }) {
  const language = useClientSettings((settings) => settings.interfaceLanguage);
  const directionPreference = useClientSettings((settings) => settings.interfaceDirection);
  const desktopLanguages = window.desktopBridge?.getPreferredSystemLanguages?.();
  const locale = resolveUiLocale(
    language,
    desktopLanguages?.length ? desktopLanguages : navigator.languages,
  );
  const direction = resolveUiDirection(locale, directionPreference);
  const value = { locale, direction, t: createUiTranslator(locale) };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- sets document language and direction before paint so portals follow the selected interface
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = direction;
  }, [locale, direction]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribe to Electron edit menus only while Windows needs the RTL presenter
  useLayoutEffect(() => {
    const bridge = window.desktopBridge;
    if (direction !== "rtl" || bridge?.getClientPlatform?.() !== "win32") return;
    return bridge.onEditContextMenu?.(showContextMenuFallback);
  }, [direction]);

  return (
    <UiLanguageContext value={value}>
      <DirectionProvider direction={direction}>{children}</DirectionProvider>
    </UiLanguageContext>
  );
}
