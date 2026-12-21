import { getMessages } from "gt-react";
import { createUiMessageResolver } from "@t3tools/client-runtime/i18n";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { confirmMock, settingsMock, hydrateMock } = vi.hoisted(() => {
  const confirmMock = vi.fn<(message: string, options?: unknown) => Promise<boolean>>();
  return {
    confirmMock,
    settingsMock: { confirmTerminalClose: true },
    hydrateMock: vi.fn<() => Promise<void>>(),
  };
});

vi.mock(import("gt-react"), async (original) => {
  const gt = await original();
  return { ...gt, getMessages: vi.fn(gt.getMessages) };
});

vi.mock("~/hooks/useSettings", () => ({
  getClientSettings: () => settingsMock,
  ensureClientSettingsHydrated: () => hydrateMock(),
}));

vi.mock("~/confirmDialog", () => ({
  requestConfirmDialog: confirmMock,
}));

import { confirmTerminalClose, isTerminalCloseConfirmPending } from "./terminalCloseConfirm";

describe("terminal close confirmation", () => {
  it("translates the question without translating the terminal name", async () => {
    vi.mocked(getMessages).mockResolvedValueOnce(createUiMessageResolver("he"));
    confirmMock.mockResolvedValue(false);
    await confirmTerminalClose(["Settings עברית 123"], {} as Window);
    expect(confirmMock.mock.calls[0]?.[0].split("\n")[0]).toBe(
      'לסגור את המסוף "Settings עברית 123"?',
    );
  });

  beforeEach(() => {
    settingsMock.confirmTerminalClose = true;
    hydrateMock.mockReset();
    hydrateMock.mockResolvedValue(undefined);
    confirmMock.mockReset();
  });

  it("closes single and multiple terminals immediately when confirmation is disabled", async () => {
    const view = {} as Window;
    settingsMock.confirmTerminalClose = false;

    await expect(confirmTerminalClose(["Terminal 1"], view)).resolves.toBe(true);
    await expect(confirmTerminalClose(["Terminal 1", "Terminal 2"], view)).resolves.toBe(true);
    expect(confirmMock).not.toHaveBeenCalled();
    expect(isTerminalCloseConfirmPending(view)).toBe(false);

    settingsMock.confirmTerminalClose = true;
    confirmMock.mockResolvedValue(false);
    await expect(confirmTerminalClose(["Terminal 1"], view)).resolves.toBe(false);
    expect(confirmMock).toHaveBeenCalledOnce();
  });
});
