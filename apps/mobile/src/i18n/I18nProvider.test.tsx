import { createUiTranslator, resolveUiLocale, type UiLocale } from "@t3tools/client-runtime/i18n";
import { getReactI18nCache } from "@generaltranslation/react-core/pure";
import { useGT } from "gt-react-native";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

vi.mock("gt-react-native", async (importOriginal) => {
  const testing = await importOriginal<typeof import("gt-react-native/testing")>();
  const pure = await import("@generaltranslation/react-core/pure");
  const { SelfLoadingGTProvider } = await import("@generaltranslation/react-core/components");
  const storage = {
    readLocale: () => nativeLocales.value,
    get: (key: string) => nativeStore.get(key),
    set: (key: string, value: string) => nativeWrites.push(() => nativeStore.set(key, value)),
  };
  return {
    ...testing,
    getNativeLocales: () => nativeLocales.value,
    initializeGT: pure.internalInitializeGTSRA,
    GTProvider: (props: React.ComponentProps<typeof testing.GTProvider>) => (
      <SelfLoadingGTProvider {...props} storage={storage} />
    ),
  };
});

const nativeStore = vi.hoisted(() => new Map<string, string>());
const nativeWrites = vi.hoisted(() => [] as Array<() => void>);
const nativeLocales = vi.hoisted(() => ({ value: ["he-IL", "en-US"] }));
const language = vi.hoisted(() => ({ value: "en" as UiLocale | "system" }));

vi.mock("react-native", () => ({
  Platform: { OS: "android" },
  I18nManager: { getConstants: () => ({ localeIdentifier: "en-US" }) },
  TurboModuleRegistry: {
    getEnforcing: () => ({
      getNativeLocales: () => ["en-US"],
      nativeStoreGet: (key: string) => nativeStore.get(key) ?? null,
      // TurboModule void methods queue work; a synchronous getter still sees the previous value.
      nativeStoreSet: (key: string, value: string) => {
        nativeWrites.push(() => nativeStore.set(key, value));
      },
    }),
  },
  StyleSheet: { create: (styles: unknown) => styles },
  View: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  ActivityIndicator: () => null,
}));
vi.mock("../state/preferences", () => ({ mobilePreferencesAtom: {} }));
vi.mock("@effect/atom-react", async () => {
  const { AsyncResult } = await import("effect/reactivity");
  return { useAtomValue: () => AsyncResult.success({ interfaceLanguage: language.value }) };
});

import { UiLanguageContext } from "../i18n";
import { I18nProvider } from "./I18nProvider";

function SettingsLabels() {
  const gt = useGT();
  return (
    <>
      <span>{[gt`Settings`, gt`Connections`, gt`General`, gt`Language`].join("|")}</span>
      <output>{gt`No settings match “${{ query: "Settings Default Claude" }}”.`}</output>
    </>
  );
}

it("loads Hebrew Settings through the native GT provider on startup and language changes", async () => {
  nativeStore.clear();
  nativeWrites.length = 0;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  using _globals = { [Symbol.dispose]: () => vi.unstubAllGlobals() };
  const container = document.createElement("div");
  const root = createRoot(container);
  using _root = { [Symbol.dispose]: () => act(() => root.unmount()) };
  const labels = () => container.querySelector("span")?.textContent;
  const render = async (preference: UiLocale | "system") => {
    language.value = preference;
    const locale = resolveUiLocale(preference, nativeLocales.value);
    await act(async () => {
      root.render(
        <UiLanguageContext.Provider
          value={{ locale, direction: "ltr", t: createUiTranslator(locale) }}
        >
          <I18nProvider>
            <SettingsLabels />
          </I18nProvider>
        </UiLanguageContext.Provider>,
      );
    });
    for (const write of nativeWrites.splice(0)) write();
  };
  await render("system");
  expect(labels()).toBe("הגדרות|חיבורים|כללי|שפה");
  expect(container.querySelector("output")?.textContent).toBe(
    "אין הגדרות שתואמות ל־“Settings Default Claude”.",
  );
  await render("en");
  expect(labels()).toBe("Settings|Connections|General|Language");
  await render("he");
  expect(labels()).toBe("הגדרות|חיבורים|כללי|שפה");

  const cache = getReactI18nCache();
  const loadTranslations = cache.loadTranslations.bind(cache);
  const spanish = Promise.withResolvers<Awaited<ReturnType<typeof loadTranslations>>>();
  using _load = vi
    .spyOn(cache, "loadTranslations")
    .mockImplementation((locale) => (locale === "es" ? spanish.promise : loadTranslations(locale)));
  await render("es");
  expect(labels()).toBe("הגדרות|חיבורים|כללי|שפה");
  await act(async () => spanish.resolve(await loadTranslations("es")));
  expect(labels()?.split("|")[0]).toBe("Ajustes");

  for (const [locale, settings] of [
    ["ar", "الإعدادات"],
    ["fa", "تنظیمات"],
    ["de", "Einstellungen"],
    ["fr", "Paramètres"],
    ["ja", "設定"],
    ["ko", "설정"],
    ["pt-BR", "Configurações"],
    ["ru", "Настройки"],
    ["zh", "设置"],
  ] as const) {
    await render(locale);
    expect(labels()?.split("|")[0], locale).toBe(settings);
    expect(container.querySelector("output")?.textContent, locale).toContain(
      "Settings Default Claude",
    );
  }
});
