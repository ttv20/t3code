import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";

import { describe, expect, it } from "vite-plus/test";

import { resolveComposerUsageWindows } from "./composerUsageIndicator.logic";

function provider(driver: "codex" | "claudeAgent" | "antigravity"): ServerProvider {
  return {
    instanceId: ProviderInstanceId.make(driver),
    driver: ProviderDriverKind.make(driver),
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt: "2026-09-22T10:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
    usageLimits: {
      checkedAt: "2026-09-22T10:00:00.000Z",
      windows: [
        {
          id: "five_hour",
          kind: "session",
          label: "Session",
          usedPercent: 38,
          resetsAt: "2026-09-22T11:47:00.000Z",
          windowDurationMins: 300,
        },
        {
          id: "seven_day",
          kind: "weekly",
          label: "Weekly",
          usedPercent: 16,
          windowDurationMins: 10_080,
        },
        {
          id: "seven_day_opus",
          kind: "weekly",
          label: "Opus weekly",
          usedPercent: 25,
          windowDurationMins: 10_080,
        },
      ],
    },
  };
}

describe("composer usage indicator", () => {
  it("selects Claude's account-wide five-hour and seven-day windows", () => {
    const usage = resolveComposerUsageWindows(provider("claudeAgent"), "claude-opus-5-5");

    expect(usage?.session?.id).toBe("five_hour");
    expect(usage?.weekly?.id).toBe("seven_day");
    expect(usage?.details).toHaveLength(3);
  });

  it("includes both Codex session and weekly limits when reported", () => {
    const usage = resolveComposerUsageWindows(provider("codex"), "gpt-5");

    expect(usage?.session?.id).toBe("five_hour");
    expect(usage?.weekly?.id).toBe("seven_day");
  });

  it.each(["codex", "claudeAgent"] as const)("retains session-only limits for %s", (driver) => {
    const original = provider(driver);
    const session = original.usageLimits!.windows[0]!;
    const usage = resolveComposerUsageWindows(
      {
        ...original,
        usageLimits: { checkedAt: original.checkedAt, windows: [session] },
      },
      "default",
    );
    expect(usage?.session).toEqual(session);
    expect(usage?.weekly).toBeNull();
  });

  it("follows the selected Antigravity model without borrowing a missing quota from another pool", () => {
    const base = provider("antigravity");
    const snapshot: ServerProvider = {
      ...base,
      models: [
        {
          slug: "gemini-4-neon",
          name: "Gemini 4 Neon",
          aliases: ["antigravity-default"],
          isCustom: false,
          capabilities: null,
        },
      ],
      usageLimits: {
        checkedAt: base.checkedAt,
        windows: [
          {
            id: "3p-5h",
            kind: "session",
            label: "Claude and GPT session",
            usedPercent: 80,
            windowDurationMins: 300,
          },
          {
            id: "gemini-5h",
            kind: "session",
            label: "Session",
            usedPercent: 20,
            windowDurationMins: 300,
          },
          {
            id: "gemini-weekly",
            kind: "weekly",
            label: "Weekly",
            usedPercent: 40,
            windowDurationMins: 10_080,
          },
        ],
      },
    };
    for (const model of ["gemini-4-neon", "antigravity-default"]) {
      const usage = resolveComposerUsageWindows(snapshot, model);
      expect(usage?.session?.usedPercent).toBe(20);
      expect(usage?.weekly?.usedPercent).toBe(40);
      expect(usage?.details).toHaveLength(3);
    }
    for (const model of ["claude-opus-5-5", "gpt-5"]) {
      const usage = resolveComposerUsageWindows(snapshot, model);
      expect(usage?.session?.usedPercent).toBe(80);
      expect(usage?.weekly).toBeNull();
    }
    expect(resolveComposerUsageWindows(snapshot, "unknown")).toBeNull();
  });

  it("omits the indicator when no supported quota windows are reported", () => {
    expect(resolveComposerUsageWindows(null, "default")).toBeNull();
    expect(
      resolveComposerUsageWindows({ ...provider("codex"), usageLimits: undefined }, "gpt-5"),
    ).toBeNull();
    expect(
      resolveComposerUsageWindows(
        {
          ...provider("codex"),
          usageLimits: { checkedAt: "2026-09-22T10:00:00.000Z", windows: [] },
        },
        "gpt-5",
      ),
    ).toBeNull();
  });
});
