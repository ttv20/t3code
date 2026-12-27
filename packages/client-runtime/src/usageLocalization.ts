import type { ProviderConsumeResetCreditInput } from "@t3tools/contracts/providerUsageLimits";
import type { ServerProviderResetCredits } from "@t3tools/contracts/providerUsageLimits";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";

import { formatDuration, resetCreditChoices } from "@t3tools/shared/usageLimitsCopy";
import { createUiTranslator, type UiLocale } from "./i18n.ts";

export function formatUiResetCreditChoices(
  credits: ServerProviderResetCredits,
  input: ProviderConsumeResetCreditInput,
  now: number,
  locale: UiLocale,
  compact = false,
) {
  const t = createUiTranslator(locale);
  return resetCreditChoices(credits, input, now, compact).map((choice) => {
    const option =
      "instanceId" in choice.input
        ? credits.options?.find((option) => option.creditId === choice.key)
        : undefined;
    return {
      ...choice,
      summary: option
        ? `${t(option.label)} · ${formatUiResetCredits({ availableCount: option.availableCount, nextExpiresAt: option.expiresAt }, now, locale, true)}`
        : formatUiResetCredits(credits, now, locale, compact),
      actionLabel: t(choice.actionLabel),
      confirmDescription: option
        ? t("{0}: {1} This cannot be undone.", { "0": t(option.label), "1": t(option.description) })
        : t(choice.confirmDescription),
    };
  });
}

/** Translate the window period while retaining a provider's model qualifier. */
export function formatUiUsageWindowLabel(
  label: string,
  locale: UiLocale,
  windowId?: string,
): string {
  if (windowId?.startsWith("gemini-") && (label === "Session" || label === "Weekly")) {
    label = `${label} · Gemini`;
  } else if (label === "Claude and GPT session" || label === "Claude and GPT weekly") {
    label = label.endsWith("session") ? "Session · Claude/GPT" : "Weekly · Claude/GPT";
  }
  if (locale === "en") return label;
  const t = createUiTranslator(locale);
  const [period = "", ...qualifiers] = label.split(" · ");
  const title =
    period === "Session" ? t("Session quota") : period === "Weekly" ? t("Weekly quota") : t(period);
  return [title, ...qualifiers].join(" · ");
}

export function formatUiUsageReset(
  window: Pick<ServerProviderUsageWindow, "resetsAt">,
  now: number,
  locale: UiLocale,
  compact = false,
): string | null {
  const resetAt = window.resetsAt ? Date.parse(window.resetsAt) : NaN;
  if (!Number.isFinite(resetAt)) return null;
  const t = createUiTranslator(locale);
  if (resetAt <= now) return t("resets now");
  if (resetAt - now < 60_000) return t("Resets momentarily");
  return t(compact ? "in {0}" : "resets in {0}", { "0": formatDuration(resetAt - now) });
}

export function formatUiResetCredits(
  credits: ServerProviderResetCredits,
  now: number,
  locale: UiLocale,
  compact = false,
): string {
  const t = createUiTranslator(locale);
  if (credits.availableCount === 0) return t("No reset credits banked");
  const summary = t(
    compact
      ? "{0} banked"
      : credits.availableCount === 1
        ? "{0} reset credit banked"
        : "{0} reset credits banked",
    { "0": credits.availableCount },
  );
  const expiresAt = credits.nextExpiresAt ? Date.parse(credits.nextExpiresAt) : NaN;
  if (!Number.isFinite(expiresAt)) return summary;
  return t(compact ? "{0} · expires in {1}" : "{0} · next expires in {1}", {
    "0": summary,
    "1": formatDuration(expiresAt - now),
  });
}
