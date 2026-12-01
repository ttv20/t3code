import { describe, expect, it } from "vite-plus/test";

import { resolveLocaleSelection } from "./locales.ts";

const SUPPORTED = ["en", "pt-BR", "zh"];

describe("resolveLocaleSelection", () => {
  it.each([
    [["pt-BR-u-nu-latn", "en-GB"], "pt-BR", "pt-BR-u-nu-latn"],
    [["PT_br-u-nu-latn"], "pt-BR", "PT-br-u-nu-latn"],
    [["zh-TW-u-nu-latn", "en-US"], "en", "en-US"],
  ] as const)("system languages %j", (systemLocales, catalogLocale, formattingLocale) => {
    expect(resolveLocaleSelection("system", systemLocales, SUPPORTED, "en")).toEqual({
      catalogLocale,
      formattingLocale,
    });
  });
});
import { nativeLanguageName } from "./locales.ts";

it.each([
  ["he", "עברית"],
  ["ar", "العربية"],
  ["fa", "فارسی"],
  ["en", "English"],
  ["pt-BR", "Português (Brasil)"],
  ["ja", "日本語"],
  ["unknown", "unknown"],
])("displays %s in its own language", (locale, name) => {
  expect(nativeLanguageName(locale)).toBe(name);
});
