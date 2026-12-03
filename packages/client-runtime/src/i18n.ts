import { formatMessageTree, isMessageTree, type MessagePlainValue } from "@generaltranslation/icu";
import { icuToMessage, messageTreeToIcu } from "@generaltranslation/icu/convert";
import { mFallback, msg, type M } from "gt-i18n";
import { createMessages, hashContent } from "gt-i18n/internal";
import { nativeLanguageName, resolveLocale } from "./locales.ts";
import { HEBREW_UI_MESSAGES } from "./locales/he.ts";
import { ARABIC_UI_MESSAGES } from "./locales/ar.ts";
import { PERSIAN_UI_MESSAGES } from "./locales/fa.ts";
import type { InterfaceDirection, InterfaceLanguage } from "@t3tools/contracts/settings";

export type UiLocale = Exclude<InterfaceLanguage, "system">;
export type UiDirection = "ltr" | "rtl";

export const INTERFACE_LANGUAGES = [
  { value: "system", label: msg("System") },
  { value: "en", label: nativeLanguageName("en") },
  { value: "he", label: nativeLanguageName("he") },
  { value: "ar", label: nativeLanguageName("ar") },
  { value: "fa", label: nativeLanguageName("fa") },
  { value: "de", label: nativeLanguageName("de") },
  { value: "es", label: nativeLanguageName("es") },
  { value: "fr", label: nativeLanguageName("fr") },
  { value: "ja", label: nativeLanguageName("ja") },
  { value: "ko", label: nativeLanguageName("ko") },
  { value: "pl", label: nativeLanguageName("pl") },
  { value: "pt-BR", label: nativeLanguageName("pt-BR") },
  { value: "ru", label: nativeLanguageName("ru") },
  { value: "sv", label: nativeLanguageName("sv") },
  { value: "zh", label: nativeLanguageName("zh") },
] as const;

export const INTERFACE_DIRECTIONS = [
  { value: "auto", label: msg("Automatic") },
  { value: "ltr", label: msg("Left to right") },
  { value: "rtl", label: msg("Right to left") },
] as const;

/** Resolve the first supported system language, with English as the fallback. */
export function resolveUiLocale(
  language: InterfaceLanguage,
  systemLanguages: readonly string[] = [],
): UiLocale {
  if (language !== "system") return language;
  const supported = INTERFACE_LANGUAGES.flatMap(({ value }) => (value === "system" ? [] : [value]));
  const normalized = systemLanguages.map((tag) => {
    const languageTag = tag.replaceAll("_", "-");
    const base = languageTag.toLowerCase().split("-")[0];
    return base === "iw" ? "he" : base === "pt" ? "pt-BR" : languageTag;
  });
  const resolved = resolveLocale(language, normalized, supported, "en");
  return supported.find((locale) => locale === resolved) ?? "en";
}

export function resolveUiDirection(locale: UiLocale, direction: InterfaceDirection): UiDirection {
  return direction === "auto" ? (["he", "ar", "fa"].includes(locale) ? "rtl" : "ltr") : direction;
}

const UI_MESSAGES: Readonly<Record<UiLocale, Readonly<Record<string, string>>>> = {
  en: {},
  de: {},
  es: {},
  fr: {},
  ja: {},
  ko: {},
  pl: {},
  "pt-BR": {},
  ru: {},
  sv: {},
  zh: {},
  he: HEBREW_UI_MESSAGES,
  ar: ARABIC_UI_MESSAGES,
  fa: PERSIAN_UI_MESSAGES,
};

type UiTranslationLookup = (locale: UiLocale, source: string) => string | undefined;
let translationLookup: UiTranslationLookup | undefined;
const translationCatalogs = new Map<string, Readonly<Record<string, unknown>>>();

export function registerUiTranslationLookup(lookup: UiTranslationLookup): void {
  translationLookup = lookup;
}

export function registerUiTranslationCatalog(locale: string, catalog: unknown): void {
  if (catalog && typeof catalog === "object" && !Array.isArray(catalog)) {
    translationCatalogs.set(locale, catalog as Readonly<Record<string, unknown>>);
  }
}

export function createCatalogMessageResolver(
  locale: string,
  catalog: Readonly<Record<string, unknown>> | undefined,
): M {
  return catalog
    ? createMessages({
        getLocale: () => locale,
        lookupTranslation: (tree, options) => catalog[hashContent(tree, options)],
      })
    : mFallback;
}

function lookupCatalogMessage(locale: UiLocale, source: string): string | undefined {
  const catalog = translationCatalogs.get(locale);
  if (!catalog) return undefined;
  try {
    const { tree } = source.includes("{") ? icuToMessage(source) : { tree: source };
    const target = catalog[hashContent(tree, { $format: "MESSAGE_TREE" })];
    if (typeof target === "string") return target;
    if (isMessageTree(target)) return messageTreeToIcu(target);
  } catch {
    // Legacy sources can contain literal braces, such as an example command.
  }
}

const searchAliasesByLocale = new Map<UiLocale, Map<string, Set<string>>>();

/** Search accepts the visible translation and its English source, including keyword phrases. */
export function uiSearchTerms(locale: UiLocale, terms: readonly string[]): readonly string[] {
  if (locale === "en") return terms;
  let aliases = searchAliasesByLocale.get(locale);
  if (!aliases) {
    aliases = new Map();
    for (const [source, translation] of Object.entries(UI_MESSAGES[locale])) {
      if (source === translation) continue;
      for (const [key, value] of [
        [source, translation],
        [translation, source],
      ] as const) {
        const normalized = key.trim().toLowerCase();
        const values = aliases.get(normalized) ?? new Set<string>();
        values.add(value);
        aliases.set(normalized, values);
      }
    }
    searchAliasesByLocale.set(locale, aliases);
  }
  const expanded = new Set(terms);
  for (const term of terms) {
    const words = term.trim().toLowerCase().split(/\s+/);
    const phrases = [term.trim().toLowerCase(), ...words];
    for (let index = 0; index < words.length - 1; index += 1) {
      phrases.push(`${words[index]} ${words[index + 1]}`);
    }
    for (const phrase of phrases) {
      for (const alias of aliases.get(phrase) ?? []) expanded.add(alias);
    }
  }
  return [...expanded];
}

// Scheduling uses Gregorian dates in every language so calendar selections and
// the server's date values describe the same day, including in Persian.
const UI_DATE_LOCALES = {
  en: "en-US",
  de: "de-DE",
  es: "es-ES",
  fr: "fr-FR",
  ja: "ja-JP",
  ko: "ko-KR",
  pl: "pl-PL",
  "pt-BR": "pt-BR",
  ru: "ru-RU",
  sv: "sv-SE",
  zh: "zh-CN",
  he: "he-IL",
  ar: "ar-u-ca-gregory",
  fa: "fa-IR-u-ca-gregory",
} as const;

const relativeTimeFormatters = new Map<UiLocale, Intl.RelativeTimeFormat>();
const dateTimeFormatters = new Map<UiLocale, Intl.DateTimeFormat>();

function formatUiDateTime(value: number, locale: UiLocale) {
  let formatter = dateTimeFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(UI_DATE_LOCALES[locale], {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    dateTimeFormatters.set(locale, formatter);
  }
  return formatter.format(value);
}

/** Format past and future instants in the interface language; reject invalid dates. */
// @effect-diagnostics-next-line globalDate:off -- UI labels also run outside an Effect runtime.
export function formatUiRelativeTime(value: string, locale: UiLocale, now = Date.now()) {
  const elapsedSeconds = (Date.parse(value) - now) / 1000;
  if (!Number.isFinite(elapsedSeconds)) return null;
  // Hermes can format calendar dates but does not provide RelativeTimeFormat.
  if (typeof Intl.RelativeTimeFormat !== "function") {
    return formatUiDateTime(Date.parse(value), locale);
  }
  let formatter = relativeTimeFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    relativeTimeFormatters.set(locale, formatter);
  }
  const magnitude = Math.abs(elapsedSeconds);
  if (magnitude < 60) return formatter.format(Math.round(elapsedSeconds), "second");
  if (magnitude < 3600) return formatter.format(Math.round(elapsedSeconds / 60), "minute");
  if (magnitude < 86400) return formatter.format(Math.round(elapsedSeconds / 3600), "hour");
  return formatter.format(Math.round(elapsedSeconds / 86400), "day");
}

// English source messages are also the fallback for UI copy awaiting translation.
// Call this only for interface labels, never for messages, paths, or provider output.

export type UiMessageValues = Readonly<Record<string, unknown>>;

export function translateUiText(
  locale: UiLocale,
  message: string,
  values?: UiMessageValues,
): string {
  const messages = UI_MESSAGES[locale];
  const translated = Object.hasOwn(messages, message)
    ? messages[message]!
    : (translationLookup?.(locale, message) ?? lookupCatalogMessage(locale, message) ?? message);
  return values
    ? translated.replace(/\{(\w+)\}/g, (token, key: string) =>
        Object.hasOwn(values, key) ? String(values[key]) : token,
      )
    : translated;
}

const structuredMessagesByLocale = new Map<UiLocale, ReadonlyMap<string, string>>();

function lookupStructuredMessage(locale: UiLocale, source: string): string | undefined {
  if (!/,(plural|select|selectordinal),/.test(source)) return undefined;
  let messages = structuredMessagesByLocale.get(locale);
  if (!messages) {
    const bySource = new Map<string, string>();
    for (const [english, translated] of Object.entries(UI_MESSAGES[locale])) {
      if (!/,\s*(plural|select|selectordinal),/.test(english)) continue;
      bySource.set(messageTreeToIcu(icuToMessage(english).tree), translated);
    }
    messages = bySource;
    structuredMessagesByLocale.set(locale, messages);
  }
  return messages.get(source);
}

export function createUiMessageResolver(locale: UiLocale): M {
  return ((message, variables) => {
    if (message == null) return message;
    if (typeof message === "string") return translateUiText(locale, message, variables);
    const source = messageTreeToIcu(message.tree);
    const target = lookupStructuredMessage(locale, source) ?? translateUiText(locale, source);
    if (source === target) return mFallback(message, variables);
    const values = { ...message.values, ...variables } as Readonly<
      Record<string, MessagePlainValue>
    >;
    const { tree, formats } = icuToMessage(target);
    return formatMessageTree(tree, locale, values, {
      formats,
      timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  }) as M;
}

/** Translate interface copy; retain numbers, elements and other slot values as supplied. */
export function createUiTranslator(locale: UiLocale) {
  function translate(message: string, values?: UiMessageValues): string;
  function translate<A>(message: A, values?: UiMessageValues): A;
  function translate(message: unknown, values?: UiMessageValues) {
    return typeof message === "string" ? translateUiText(locale, message, values) : message;
  }
  return translate;
}

/** Stable slot identities let inline controls survive reordered translations. */
export function splitUiTextSlots(message: string) {
  const occurrences = new Map<string, number>();
  return message.split(/(\{\d+\})/g).map((text, index) => {
    const slot = /^\{(\d+)\}$/.exec(text)?.[1] ?? null;
    if (slot === null) return { key: `text-${index}`, text, slot };
    const occurrence = occurrences.get(slot) ?? 0;
    occurrences.set(slot, occurrence + 1);
    return { key: `slot-${slot}-${occurrence}`, text, slot };
  });
}

export function resolveInterfaceLanguage(value: string): InterfaceLanguage {
  return INTERFACE_LANGUAGES.find(({ value: supported }) => supported === value)?.value ?? "system";
}
