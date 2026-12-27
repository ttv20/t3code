import type { Notification, NotificationResponse } from "expo-notifications";
import * as Notifications from "expo-notifications";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { foregroundNotificationBehavior } from "./foregroundNotificationBehavior";

import {
  consumeLastAgentNotificationResponse,
  dismissLocalCompletionNotificationsOnScreen,
} from "./notificationResponseConsumer";
import { consumeAndroidLaunchIntent } from "../../native/androidLaunchIntent";
import { setAndroidThreadOnScreen } from "./androidNotifications";
import {
  installAgentNotificationNavigation,
  setAgentNotificationPathname,
} from "./notificationNavigation";

import {
  extractAgentNotificationDeepLink,
  routeAgentNotificationResponseOnce,
  threadDeepLinkOnScreen,
} from "./notificationPayload";

const readyQueue = vi.hoisted(() => [] as Array<() => void>);

vi.mock("react-native", () => ({
  Platform: { OS: "android" },
  AppState: { addEventListener: vi.fn(() => ({ remove: vi.fn() })) },
}));
vi.mock("expo-notifications", () => ({
  getPresentedNotificationsAsync: vi.fn(async () => []),
  setNotificationHandler: vi.fn(),
  addNotificationResponseReceivedListener: vi.fn(() => ({ remove: vi.fn() })),
  getLastNotificationResponseAsync: vi.fn(),
  clearLastNotificationResponseAsync: vi.fn(),
}));
vi.mock("../../lib/rootNavigation", () => ({
  whenRootNavigationReady: (callback: () => void) => {
    readyQueue.push(callback);
  },
}));
vi.mock("../../native/androidLaunchIntent", () => ({
  consumeAndroidLaunchIntent: vi.fn(),
}));
vi.mock("./androidNotifications", () => ({ setAndroidThreadOnScreen: vi.fn() }));

function responseWithData(data: Record<string, unknown>, identifier = "notification-1") {
  return {
    notification: {
      request: {
        identifier,
        content: {
          data,
        },
      },
    },
  };
}

afterEach(() => {
  readyQueue.length = 0;
  vi.restoreAllMocks();
});

describe("dismissLocalCompletionNotificationsOnScreen", () => {
  const notification = (identifier: string, data: Record<string, unknown>) =>
    responseWithData(data, identifier).notification as Notification;

  it.each([
    { environmentId: "env 1", threadId: "thread/2", pathname: "/threads/env%201/thread%2F2" },
    { environmentId: "env", threadId: "mcp:thread", pathname: "/threads/env/mcp:thread" },
    { environmentId: "env", threadId: "mcp:thread/2", pathname: "/threads/env/mcp:thread%2f2" },
    {
      environmentId: "env",
      threadId: "literal%3Athread",
      pathname: "/threads/env/literal%253Athread",
    },
    { environmentId: "env", threadId: "שיחה:2", pathname: "/threads/env/שיחה:2" },
  ])(
    "removes only the opened environment/thread alerts for $threadId",
    async ({ environmentId, threadId, pathname }) => {
      const data = { localCompletion: true, environmentId, threadId };
      const presented = [
        notification("current", data),
        notification("legacy", { ...data, runId: "old" }),
        notification("other-environment", { ...data, environmentId: "other" }),
        notification("other-thread", { ...data, threadId: "other" }),
        notification("push", { ...data, localCompletion: false }),
        notification("unrelated", {}),
      ];
      const dismissed: string[] = [];
      await dismissLocalCompletionNotificationsOnScreen({
        threadOnScreen: () => threadDeepLinkOnScreen(pathname),
        getPresented: () => Promise.resolve(presented),
        dismiss: async (id) => {
          dismissed.push(id);
        },
      });
      expect(dismissed).toEqual(["current", "legacy"]);
    },
  );

  it.each([null, "/threads/env/other"])(
    "rechecks the visible thread after reading alerts when it changes to %s",
    async (nextPath) => {
      let onScreen: string | null = "/threads/env/thread";
      let resolve!: (notifications: Notification[]) => void;
      const presented = new Promise<Notification[]>((done) => {
        resolve = done;
      });
      const dismissed: string[] = [];
      const pending = dismissLocalCompletionNotificationsOnScreen({
        threadOnScreen: () => onScreen,
        getPresented: () => presented,
        dismiss: async (id) => {
          dismissed.push(id);
        },
      });
      onScreen = nextPath;
      resolve([
        notification("alert", { localCompletion: true, environmentId: "env", threadId: "thread" }),
      ]);
      await pending;
      expect(dismissed).toEqual([]);
    },
  );
});

describe("consumeLastAgentNotificationResponse", () => {
  it("reports routing failures before clearing the response", async () => {
    const cause = new Error("notification routing unavailable");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = responseWithData({}, "notification-route") as NotificationResponse;
    const clearLastResponse = vi.fn(() => Promise.resolve());

    await consumeLastAgentNotificationResponse({
      getLastResponse: () => Promise.resolve(response),
      clearLastResponse,
      handleResponse: () => {
        throw cause;
      },
    });

    expect(clearLastResponse).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith(
      expect.objectContaining({
        _tag: "NotificationNavigationError",
        operation: "route",
        notificationId: "notification-route",
      }),
    );
  });
});

describe("extractAgentNotificationDeepLink", () => {
  it("uses explicit deep links from APNs payload data", () => {
    expect(
      extractAgentNotificationDeepLink(
        responseWithData({
          deepLink: "/threads/env/thread",
          environmentId: "ignored",
          threadId: "ignored",
        }),
      ),
    ).toBe("/threads/env/thread");
  });

  it("falls back to the thread route from environment and thread ids", () => {
    expect(
      extractAgentNotificationDeepLink(
        responseWithData({
          environmentId: "env 1",
          threadId: "thread/2",
        }),
      ),
    ).toBe("/threads/env%201/thread%2F2");
  });

  it("ignores malformed or external links", () => {
    expect(
      extractAgentNotificationDeepLink(responseWithData({ deepLink: "https://example.com" })),
    ).toBeNull();
    expect(
      extractAgentNotificationDeepLink(responseWithData({ deepLink: "/settings" })),
    ).toBeNull();
    expect(
      extractAgentNotificationDeepLink(responseWithData({ deepLink: "//example.com" })),
    ).toBeNull();
    expect(
      extractAgentNotificationDeepLink(responseWithData({ deepLink: "/threads/env/thread?x=1" })),
    ).toBeNull();
    expect(extractAgentNotificationDeepLink({})).toBeNull();
  });
});

describe("routeAgentNotificationResponseOnce", () => {
  it("retries a failed initial response and deduplicates it after navigation succeeds", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = responseWithData({ deepLink: "/threads/env/thread" }) as NotificationResponse;
    const handledResponseIds = new Set<string>();
    const navigate = vi.fn().mockImplementationOnce(() => {
      throw new Error("navigation not ready");
    });
    const clearLastResponse = vi.fn(() => Promise.resolve());
    const consume = () =>
      consumeLastAgentNotificationResponse({
        getLastResponse: () => Promise.resolve(response),
        clearLastResponse,
        handleResponse: (response) =>
          routeAgentNotificationResponseOnce({ handledResponseIds, response, navigate }),
      });

    await consume();
    expect(handledResponseIds.size).toBe(0);
    expect(clearLastResponse).not.toHaveBeenCalled();

    await consume();
    expect(navigate).toHaveBeenCalledTimes(2);
    expect(navigate).toHaveBeenLastCalledWith("/threads/env/thread");
    expect(clearLastResponse).toHaveBeenCalledOnce();

    routeAgentNotificationResponseOnce({ handledResponseIds, response, navigate });
    expect(navigate).toHaveBeenCalledTimes(2);
  });

  it("discards malformed destination ids without leaving the response pending", async () => {
    const response = responseWithData({
      environmentId: "env",
      threadId: "\ud800",
    }) as NotificationResponse;
    const handledResponseIds = new Set<string>();
    const navigate = vi.fn();
    const clearLastResponse = vi.fn(() => Promise.resolve());

    await consumeLastAgentNotificationResponse({
      getLastResponse: () => Promise.resolve(response),
      clearLastResponse,
      handleResponse: (response) =>
        routeAgentNotificationResponseOnce({ handledResponseIds, response, navigate }),
    });

    expect(navigate).not.toHaveBeenCalled();
    expect(clearLastResponse).toHaveBeenCalledOnce();
    expect(handledResponseIds.has("notification-1")).toBe(true);
  });

  it("does not navigate twice when the initial and listener responses refer to one notification", () => {
    const handledResponseIds = new Set<string>();
    const navigations: Array<string> = [];
    const response = responseWithData({
      environmentId: "env",
      threadId: "thread",
    });

    routeAgentNotificationResponseOnce({
      handledResponseIds,
      response,
      navigate: (deepLink) => navigations.push(deepLink),
    });
    routeAgentNotificationResponseOnce({
      handledResponseIds,
      response,
      navigate: (deepLink) => navigations.push(deepLink),
    });

    expect(navigations).toEqual(["/threads/env/thread"]);
    for (const runId of ["run-1", "run-1", "run-2", "run-2"]) {
      routeAgentNotificationResponseOnce({
        handledResponseIds,
        response: responseWithData(
          { localCompletion: true, environmentId: "env", threadId: "thread", runId },
          "local-thread",
        ),
        navigate: (deepLink) => navigations.push(deepLink),
      });
    }
    expect(navigations).toEqual([
      "/threads/env/thread",
      "/threads/env/thread",
      "/threads/env/thread",
    ]);
  });
});

it("suppresses a local completion that arrives after foregrounding, while retaining push presentation rules", () => {
  const local = responseWithData({
    localCompletion: true,
    environmentId: "env",
    threadId: "other-thread",
  });
  expect(
    foregroundNotificationBehavior(
      local.notification as Notification,
      "/threads/env/current-thread",
    ),
  ).toMatchObject({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false });
  const push = responseWithData({ environmentId: "env", threadId: "other-thread" });
  expect(
    foregroundNotificationBehavior(
      push.notification as Notification,
      "/threads/env/current-thread",
    ),
  ).toMatchObject({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true });
  expect(
    foregroundNotificationBehavior(push.notification as Notification, "/threads/env/other-thread"),
  ).toMatchObject({ shouldShowBanner: false });
});

describe("installAgentNotificationNavigation", () => {
  const flushReady = () => {
    for (const callback of readyQueue.splice(0)) callback();
  };

  it.each([false, true])(
    "waits for root navigation readiness to consume the cold-start notification intent and keeps routing when cleanup rejects: %s",
    async (cleanupRejects) => {
      const response = responseWithData({ deepLink: "/threads/env/cold" }) as NotificationResponse;
      const getLastResponse = vi.mocked(Notifications.getLastNotificationResponseAsync);
      const clearLastResponse = vi.mocked(Notifications.clearLastNotificationResponseAsync);
      const consumeLaunchIntent = vi.mocked(consumeAndroidLaunchIntent);
      getLastResponse.mockReset().mockResolvedValue(response);
      clearLastResponse.mockReset().mockResolvedValue();
      consumeLaunchIntent.mockReset().mockImplementation(async () => {
        if (cleanupRejects) throw new Error("native bridge failed");
        return true;
      });
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const navigate = vi.fn();
      const dispose = installAgentNotificationNavigation(navigate);

      try {
        await getLastResponse.mock.results[0]!.value;
        expect(navigate).toHaveBeenCalledExactlyOnceWith("/threads/env/cold");
        expect(clearLastResponse).toHaveBeenCalledOnce();
        expect(consumeLaunchIntent).not.toHaveBeenCalled();

        await clearLastResponse.mock.results[0]!.value;
        await Promise.resolve();
        expect(consumeLaunchIntent).not.toHaveBeenCalled();

        flushReady();
        expect(consumeLaunchIntent).toHaveBeenCalledExactlyOnceWith("notification");
        await consumeLaunchIntent.mock.results[0]!.value.catch(() => {});
        expect(warn).toHaveBeenCalledTimes(cleanupRejects ? 1 : 0);

        const handleResponse = vi
          .mocked(Notifications.addNotificationResponseReceivedListener)
          .mock.calls.at(-1)![0];
        handleResponse(response);
        expect(navigate).toHaveBeenCalledTimes(1);
        handleResponse(
          responseWithData(
            { deepLink: "/threads/env/warm" },
            "notification-2",
          ) as NotificationResponse,
        );
        expect(navigate).toHaveBeenCalledTimes(2);
        expect(navigate).toHaveBeenLastCalledWith("/threads/env/warm");
      } finally {
        dispose();
      }
    },
  );

  it("keeps only the open thread's alerts quiet when its id has a colon", async () => {
    vi.mocked(Notifications.getLastNotificationResponseAsync).mockReset().mockResolvedValue(null);
    const dispose = installAgentNotificationNavigation(vi.fn());
    const { handleNotification } = vi
      .mocked(Notifications.setNotificationHandler)
      .mock.calls.at(-1)![0]!;
    const showsBanner = async (threadId: string) => {
      const deepLink = `/threads/env/${encodeURIComponent(threadId)}`;
      const { notification } = responseWithData({ deepLink }) as NotificationResponse;
      return (await handleNotification(notification)).shouldShowBanner;
    };

    try {
      setAgentNotificationPathname("/threads/env/mcp:launch:1/files");
      expect(setAndroidThreadOnScreen).toHaveBeenLastCalledWith("/threads/env/mcp%3Alaunch%3A1");
      expect(await showsBanner("mcp:launch:1")).toBe(false);
      expect(await showsBanner("mcp:launch:2")).toBe(true);

      // React Navigation's path while the side inspector is open on a wide layout.
      setAgentNotificationPathname("/threads/env/mcp:launch:1?inspector=%5Bobject%20Object%5D");
      expect(await showsBanner("mcp:launch:1")).toBe(false);
      expect(await showsBanner("mcp:launch:2")).toBe(true);

      setAgentNotificationPathname("/");
      expect(await showsBanner("mcp:launch:1")).toBe(true);
    } finally {
      setAgentNotificationPathname("/");
      dispose();
    }
  });

  it("skips consuming the cold-start notification intent if disposed before root navigation is ready", async () => {
    const response = responseWithData({
      deepLink: "/threads/env/disposed",
    }) as NotificationResponse;
    const getLastResponse = vi.mocked(Notifications.getLastNotificationResponseAsync);
    const clearLastResponse = vi.mocked(Notifications.clearLastNotificationResponseAsync);
    const consumeLaunchIntent = vi.mocked(consumeAndroidLaunchIntent);
    getLastResponse.mockReset().mockResolvedValue(response);
    clearLastResponse.mockReset().mockResolvedValue();
    consumeLaunchIntent.mockReset().mockResolvedValue(true);

    const navigate = vi.fn();
    const disposeAfterClear = installAgentNotificationNavigation(navigate);
    await getLastResponse.mock.results[0]!.value;
    await clearLastResponse.mock.results[0]!.value;
    await Promise.resolve();
    expect(consumeLaunchIntent).not.toHaveBeenCalled();

    disposeAfterClear();
    flushReady();
    expect(consumeLaunchIntent).not.toHaveBeenCalled();

    let resolveClear!: () => void;
    getLastResponse.mockReset().mockResolvedValue(response);
    clearLastResponse.mockReset().mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveClear = resolve;
        }),
    );
    consumeLaunchIntent.mockReset().mockResolvedValue(true);

    const disposeDuringClear = installAgentNotificationNavigation(navigate);
    await getLastResponse.mock.results[0]!.value;
    disposeDuringClear();
    resolveClear();
    await clearLastResponse.mock.results[0]!.value;
    await Promise.resolve();
    expect(readyQueue).toHaveLength(0);
    flushReady();
    expect(consumeLaunchIntent).not.toHaveBeenCalled();
  });
});
