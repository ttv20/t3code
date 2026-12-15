import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const settings = vi.hoisted(() => ({ interfaceLanguage: "system" }));

vi.mock("gt-react", () => ({
  setLocale: vi.fn(async (_locale: string) => {}),
  onLocaleChange: vi.fn(),
}));
vi.mock("../hooks/useSettings", () => ({
  getClientSettings: () => settings,
  subscribeClientSettings: () => () => {},
}));

describe("startI18n", () => {
  let languages: string[];

  beforeEach(() => {
    vi.resetModules();
    languages = ["en-US"];
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("navigator", {
      get languages() {
        return languages;
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // A fixed language keeps its catalog, but its formatting locale still follows the browser.
  it.each([
    ["system", "fr", undefined],
    ["en", "en", "en"],
  ])(
    "with language %s, browser languagechange selects %s",
    async (language, locale, formatting) => {
      settings.interfaceLanguage = language;
      const { setLocale } = await import("gt-react");
      const { getFormattingLocale, startI18n, whenLocaleReady } = await import("./runtime");
      startI18n();
      await whenLocaleReady();
      expect(setLocale).toHaveBeenLastCalledWith("en");
      expect(getFormattingLocale()).toBeUndefined();

      languages = ["fr-CA", "en-US"];
      window.dispatchEvent(new Event("languagechange"));
      await whenLocaleReady();

      expect(setLocale).toHaveBeenLastCalledWith(locale);
      expect(getFormattingLocale()).toBe(formatting);
    },
  );
});
