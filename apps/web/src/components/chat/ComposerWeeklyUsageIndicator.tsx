import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ServerProvider } from "@t3tools/contracts/server";
import type { ServerProviderUsageLimits } from "@t3tools/contracts/providerUsageLimits";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import {
  formatUiResetCreditChoices,
  formatUiUsageReset,
  formatUiUsageWindowLabel,
} from "@t3tools/client-runtime/usage-localization";

import { Fragment, useState } from "react";
import { useMessages } from "gt-react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { usePrimarySettings } from "../../hooks/useSettings";
import { useUiLanguage } from "../../i18n";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { formatChatTimestampTooltip } from "../../timestampFormat";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { RefreshIcon } from "../ui/refresh-icon";
import { barColor, ResetCreditDialog, useResetCredit } from "../usage/UsageLimits";
import {
  resolveComposerUsageWindows,
  type ComposerUsageWindows,
} from "./composerUsageIndicator.logic";

function UsageMeter({
  window,
  driver,
  now,
  compact = false,
}: {
  readonly window: ServerProviderUsageWindow;
  readonly driver: ServerProvider["driver"];
  readonly now: number;
  readonly compact?: boolean;
}) {
  const { t: uiT, locale } = useUiLanguage();
  const label =
    driver !== "antigravity" && window.kind === "session" && window.windowDurationMins === 300
      ? uiT("5-hour quota")
      : formatUiUsageWindowLabel(window.label, locale, window.id);
  const highUsage = window.usedPercent > 80;
  const resetsIn = formatUiUsageReset(window, now, locale, compact);
  const compactLabel =
    window.windowDurationMins === 300 ? "5h" : window.windowDurationMins === 10_080 ? "7d" : label;
  return (
    <span
      className={
        compact
          ? "grid w-36 min-w-0 grid-cols-[1rem_minmax(0,1fr)_auto_auto] items-center gap-1 text-3xs leading-3"
          : "flex min-w-0 flex-col gap-1"
      }
    >
      <span className={compact ? "contents" : "flex items-center justify-between gap-2 text-xs"}>
        <span className="truncate text-muted-foreground" dir={compact ? "auto" : undefined}>
          {compact ? compactLabel : label}
        </span>
        <span
          className={
            compact
              ? `col-start-3 row-start-1 tabular-nums ${highUsage ? "text-destructive" : "text-muted-foreground"}`
              : highUsage
                ? "shrink-0 text-destructive tabular-nums"
                : "shrink-0 tabular-nums"
          }
          dir={compact ? "ltr" : undefined}
        >
          {compact
            ? `${Math.round(window.usedPercent)}%`
            : uiT("{0}% used", { "0": Math.round(window.usedPercent) })}
        </span>
      </span>
      <span
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={window.usedPercent}
        className={
          compact
            ? "relative h-0.5 overflow-hidden rounded-full bg-muted"
            : "relative h-1.5 overflow-hidden rounded-full bg-muted"
        }
      >
        <span
          className="absolute inset-y-0 start-0 rounded-full"
          style={{
            width: `${window.usedPercent}%`,
            backgroundColor: highUsage ? "var(--destructive)" : barColor(driver),
          }}
        />
      </span>
      {resetsIn ? (
        <span
          className={
            compact
              ? "whitespace-nowrap text-muted-foreground tabular-nums"
              : "text-2xs text-muted-foreground tabular-nums"
          }
        >
          {resetsIn}
        </span>
      ) : null}
    </span>
  );
}

export function ComposerUsageIndicator({
  environmentId,
  provider,
  model,
}: {
  readonly environmentId: EnvironmentId;
  readonly provider: ServerProvider | null;
  readonly model: string;
}) {
  const usage = resolveComposerUsageWindows(provider, model);
  if (!provider?.usageLimits || !usage) return null;
  return (
    <ComposerUsagePanel
      key={`${environmentId}:${provider.instanceId}`}
      environmentId={environmentId}
      provider={provider}
      limits={provider.usageLimits}
      usage={usage}
    />
  );
}

function ComposerUsagePanel({
  environmentId,
  provider,
  limits,
  usage,
}: {
  readonly environmentId: EnvironmentId;
  readonly provider: ServerProvider;
  readonly limits: ServerProviderUsageLimits;
  readonly usage: ComposerUsageWindows;
}) {
  const { t: uiT, locale } = useUiLanguage();
  const m = useMessages();
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const reset = useResetCredit(environmentId);
  const now = Date.parse(`${useNowMinute()}:00.000Z`);
  const windows = [usage.session, usage.weekly].filter((window) => window !== null);
  const credits = limits.resetCredits;
  const resetChoices = credits
    ? formatUiResetCreditChoices(credits, { instanceId: provider.instanceId }, now, locale)
    : [];
  const refresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    await refreshProviders({ environmentId, input: { instanceId: provider.instanceId } }).finally(
      () => setIsRefreshing(false),
    );
  };

  return (
    <div
      data-chat-composer-usage
      className="mx-auto min-w-0 max-w-full rounded-sm bg-background px-1 py-0.5"
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="flex max-w-full cursor-pointer items-center justify-center gap-2 rounded-sm text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            />
          }
        >
          {windows.map((window, index) => (
            <Fragment key={window.id}>
              {index > 0 ? <span aria-hidden className="h-2.5 w-px shrink-0 bg-border" /> : null}
              <UsageMeter window={window} driver={provider.driver} now={now} compact />
            </Fragment>
          ))}
        </PopoverTrigger>
        <PopoverPopup side="top" align="end" width="md" padding="compact">
          <div className="flex flex-col gap-3 text-start">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-xs font-medium">
                {uiT("{0} usage", { "0": usage.providerLabel })}
              </span>
              {provider.auth.email ? (
                <span className="truncate text-2xs text-muted-foreground" dir="auto">
                  {provider.auth.email}
                </span>
              ) : null}
            </div>
            {usage.details.map((window) => (
              <div key={window.id} className="flex flex-col gap-0.5">
                <UsageMeter window={window} driver={provider.driver} now={now} />
                {window.resetsAt ? (
                  <span className="text-2xs text-muted-foreground tabular-nums">
                    {uiT("Quota resets")}{" "}
                    {formatChatTimestampTooltip(window.resetsAt, timestampFormat, m)}
                  </span>
                ) : null}
              </div>
            ))}
            {resetChoices.map((choice) => (
              <div key={choice.key} className="flex flex-col items-start gap-2">
                <span className="text-2xs text-muted-foreground tabular-nums">
                  {choice.summary}
                </span>
                {choice.availableCount > 0 ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={reset.busyKey !== null || !reset.canManageProviders}
                    onClick={() => {
                      setOpen(false);
                      reset.confirm(choice);
                    }}
                  >
                    {reset.busyKey === choice.key ? uiT("Using…") : choice.actionLabel}
                  </Button>
                ) : null}
              </div>
            ))}
            <div className="flex flex-wrap justify-between gap-x-3 text-2xs text-muted-foreground">
              <span>{uiT("Last checked")}</span>
              <span className="tabular-nums">
                {formatChatTimestampTooltip(limits.checkedAt, timestampFormat, m)}
              </span>
            </div>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={isRefreshing}
              onClick={() => void refresh()}
            >
              <RefreshIcon size="sm" refreshing={isRefreshing} />
              {isRefreshing ? uiT("Refreshing…") : uiT("Refresh now")}
            </Button>
          </div>
        </PopoverPopup>
      </Popover>
      <ResetCreditDialog
        accountLabel={provider.auth.email ?? undefined}
        choice={reset.choice}
        open={reset.confirming}
        onOpenChange={reset.setConfirming}
        onConfirm={() => void reset.redeem()}
        disabled={reset.busyKey !== null || !reset.canManageProviders}
      />
      {reset.status ? (
        <p role="status" className="mt-2 text-xs">
          {reset.status}
        </p>
      ) : null}
    </div>
  );
}
