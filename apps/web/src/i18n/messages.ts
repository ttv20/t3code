import { getCurrentMessages, mFallback, type M, type Msg } from "gt-react";
import { createCatalogMessageResolver } from "@t3tools/client-runtime/i18n";

import { DEFAULT_LOCALE } from "./locales";

export type MessageResolver = M;

/** `T` as a constant table holds it: its `label` is still a `msg()` message for `m()` to resolve. */
export type Unresolved<T> = T extends unknown
  ? Omit<T, "label"> & { readonly label: string | Msg }
  : never;

let activeLocale = DEFAULT_LOCALE;
let activeMessages: M = mFallback;

/** The runtime calls this once the locale's catalog is loaded, before React renders it. */
export function setActiveLocale(locale: string, catalog?: Readonly<Record<string, unknown>>): void {
  activeLocale = locale;
  activeMessages = createCatalogMessageResolver(locale, catalog);
}

/** The UI language for Intl formatting outside React; components use GT's `useLocale()`. */
export function getActiveLocale(): string {
  return activeLocale;
}

/**
 * Resolves a `msg()` message in the language on screen, at call time. For code outside React
 * (toasts, stores, announcements). Components use `useMessages()` so they re-render on a switch;
 * text set outside React is set again in a GT `onCurrentMessagesChange()` listener.
 * Before the provider mounts, notifications can use the catalog that startup already loaded.
 */
export const m = ((message, values) =>
  (getCurrentMessages() ?? activeMessages)(message, values)) as M;
