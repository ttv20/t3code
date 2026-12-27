import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";
import { enabledEnvironmentIds } from "@t3tools/client-runtime/state/connections";
import { isShownUnderParent } from "@t3tools/client-runtime/state/threads";

import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";
import { environmentCatalog } from "../../connection/catalog";
import { appAtomRegistry } from "../../state/atom-registry";
import { mobilePreferencesAtom } from "../../state/preferences";
import { environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { environmentShell } from "../../state/shell";
import { environmentThreadShells } from "../../state/threads";
import { readUiTranslator } from "../../state/ui-language";
import { scheduleAndroidNotificationGrace } from "./androidNotifications";
import {
  createLocalCompletionNotifications,
  localCompletionAllowed,
  localCompletionNotificationRequest,
  localCompletionThread,
  presentLocalCompletionNotification,
  readLocalCompletionNotificationIds,
  supersededLocalCompletionNotificationIds,
  type LocalCompletionThread,
} from "./localCompletionNotifications";
import { hasAgentAwarenessPushRegistration } from "./remoteRegistration";

export function installLocalCompletionNotifications(): () => void {
  if (Platform.OS !== "android") return () => undefined;
  let disposed = false;
  const subscriptions = new Map<EnvironmentId, () => void>();
  const canNotify = (environmentId: string) => {
    const preferences = appAtomRegistry.get(mobilePreferencesAtom);
    const env = EnvironmentId.make(environmentId);
    return (
      !disposed &&
      localCompletionAllowed({
        appState: AppState.currentState,
        enabled:
          AsyncResult.isSuccess(preferences) &&
          preferences.value.localCompletionNotificationsEnabled !== false,
        connected:
          appAtomRegistry.get(environmentPresentations.presentationAtom(env))?.connection.phase ===
          "connected",
        pushRegistered: hasAgentAwarenessPushRegistration(),
        publishesActivity: appAtomRegistry.get(serverEnvironment.configValueAtom(env))?.environment
          .capabilities.agentActivityPublishing,
      })
    );
  };
  const dismissRead = async (environmentId: EnvironmentId) => {
    const presented = await Notifications.getPresentedNotificationsAsync();
    if (disposed || presented.length === 0) return;
    const shell = appAtomRegistry.get(environmentShell.stateValueAtom(environmentId));
    if (shell.status !== "live" || Option.isNone(shell.snapshot)) return;
    const threads = shell.snapshot.value.threads;
    const ids = readLocalCompletionNotificationIds(presented, environmentId, (id) => {
      const raw = threads.find((thread) => thread.id === id);
      return raw ? localCompletionThread(environmentId, raw) : undefined;
    });
    await Promise.all(ids.map((id) => Notifications.dismissNotificationAsync(id)));
  };
  const present = (environmentId: string, thread: LocalCompletionThread) => {
    const env = EnvironmentId.make(environmentId);
    return presentLocalCompletionNotification({
      thread,
      current: () => {
        const shell = appAtomRegistry.get(environmentShell.stateValueAtom(env));
        const raw = Option.isSome(shell.snapshot)
          ? shell.snapshot.value.threads.find((candidate) => candidate.id === thread.id)
          : undefined;
        return {
          generation: shell.generation,
          live: shell.status === "live",
          thread: raw ? localCompletionThread(env, raw) : undefined,
        };
      },
      canNotify: () => canNotify(environmentId),
      permitted: async () => (await Notifications.getPermissionsAsync()).granted,
      configureChannel: async () => {
        await Notifications.setNotificationChannelAsync("agent-alerts", {
          name: readUiTranslator()("Agent alerts"),
          importance: Notifications.AndroidImportance.HIGH,
        });
        const superseded = supersededLocalCompletionNotificationIds(
          await Notifications.getPresentedNotificationsAsync(),
          environmentId,
          thread,
        );
        await Promise.all(superseded.map((id) => Notifications.dismissNotificationAsync(id)));
      },
      schedule: async (latest) => {
        await Notifications.scheduleNotificationAsync(
          localCompletionNotificationRequest(
            environmentId,
            latest,
            readUiTranslator()("Thread completed"),
          ),
        );
        // A remote visit can race Android posting the notification.
        await dismissRead(env);
      },
    });
  };
  const tracker = createLocalCompletionNotifications({
    canNotify,
    schedule: scheduleAndroidNotificationGrace,
    notify: (environmentId, thread) => {
      void present(environmentId, thread).catch((error) =>
        console.warn("Could not show local completion notification.", error),
      );
    },
  });
  const watch = (environmentId: EnvironmentId) => {
    let liveGeneration: number | undefined;
    let previous = new Map<
      string,
      { raw: OrchestrationV2ThreadShell; observation: LocalCompletionThread }
    >();
    return appAtomRegistry.subscribe(
      environmentShell.stateValueAtom(environmentId),
      (shell) => {
        const delegated = appAtomRegistry.get(environmentThreadShells.delegatedUnderParentAtom);
        const next = new Map<
          string,
          { raw: OrchestrationV2ThreadShell; observation: LocalCompletionThread }
        >();
        const live = shell.status === "live";
        let checkVisits = live && liveGeneration !== shell.generation;
        liveGeneration = live ? shell.generation : undefined;
        tracker.observe(environmentId, {
          generation: shell.generation,
          live,
          threads: Option.isSome(shell.snapshot)
            ? shell.snapshot.value.threads
                .filter(
                  (thread) =>
                    !isShownUnderParent(
                      { environmentId, threadId: thread.id },
                      thread.lineage,
                      delegated,
                    ),
                )
                .map((raw) => {
                  const prior = previous.get(raw.id);
                  const observation =
                    prior?.raw === raw
                      ? prior.observation
                      : localCompletionThread(environmentId, raw);
                  if (
                    live &&
                    observation.visitedAt != null &&
                    observation.visitedAt !== prior?.observation.visitedAt
                  )
                    checkVisits = true;
                  next.set(raw.id, { raw, observation });
                  return observation;
                })
            : [],
        });
        previous = next;
        if (checkVisits)
          void dismissRead(environmentId).catch((error) =>
            console.warn("Could not dismiss read completion notifications.", error),
          );
      },
      { immediate: true },
    );
  };
  const unsubscribe = appAtomRegistry.subscribe(
    environmentCatalog.catalogValueAtom,
    (catalog) => {
      const ids = new Set(enabledEnvironmentIds(catalog));
      for (const [environmentId, close] of subscriptions)
        if (!ids.has(environmentId)) {
          close();
          subscriptions.delete(environmentId);
          tracker.forget(environmentId);
        }
      for (const environmentId of ids)
        if (!subscriptions.has(environmentId))
          subscriptions.set(environmentId, watch(environmentId));
    },
    { immediate: true },
  );
  return () => {
    disposed = true;
    unsubscribe();
    for (const close of subscriptions.values()) close();
    subscriptions.clear();
    tracker.dispose();
  };
}
