import type { ServerProvider } from "@t3tools/contracts/server";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";

import { antigravityModelPool } from "@t3tools/shared/usageLimits";

export interface ComposerUsageWindows {
  readonly providerLabel: "Claude" | "Codex" | "Antigravity";
  readonly session: ServerProviderUsageWindow | null;
  readonly weekly: ServerProviderUsageWindow | null;
  readonly details: readonly ServerProviderUsageWindow[];
}

function longestWindow(
  windows: readonly ServerProviderUsageWindow[],
  kind: ServerProviderUsageWindow["kind"],
): ServerProviderUsageWindow | null {
  return (
    windows
      .filter((window) => window.kind === kind)
      .sort((left, right) => (right.windowDurationMins ?? 0) - (left.windowDurationMins ?? 0))[0] ??
    null
  );
}

export function resolveComposerUsageWindows(
  provider: ServerProvider | null,
  model: string,
): ComposerUsageWindows | null {
  const details = provider?.usageLimits?.windows;
  if (!provider || !details?.length) return null;
  let windows = details;
  let providerLabel: ComposerUsageWindows["providerLabel"];
  switch (provider.driver) {
    case "antigravity": {
      const pool = antigravityModelPool(provider, model);
      if (!pool) return null;
      windows = details.filter((window) => window.id.startsWith(`${pool}-`));
      providerLabel = "Antigravity";
      break;
    }
    case "claudeAgent":
      providerLabel = "Claude";
      break;
    case "codex":
      providerLabel = "Codex";
      break;
    default:
      return null;
  }

  const session =
    windows.find((window) => window.id === "five_hour") ?? longestWindow(windows, "session");
  const weekly =
    windows.find((window) => window.id === "seven_day") ?? longestWindow(windows, "weekly");
  return session || weekly ? { providerLabel, session, weekly, details } : null;
}
