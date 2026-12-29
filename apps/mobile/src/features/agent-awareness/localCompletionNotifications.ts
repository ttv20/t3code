import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";
import type { NotificationRequestInput } from "expo-notifications";
import { presentThreadShell, threadFollowsConnection } from "@t3tools/client-runtime/state/models";
import { WORKING_EXIT_GRACE_MS } from "@t3tools/client-runtime/state/thread-inbox";

import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-list";

export interface LocalCompletionThread {
  readonly id: string;
  readonly runId: string | null;
  readonly completed: boolean;
  readonly working?: boolean;
  readonly completedAt?: number | null;
  readonly visitedAt?: number | null;
  readonly quiet: boolean;
  readonly title: string;
}
const localCompletionNotificationId = (environmentId: string, threadId: string) =>
  JSON.stringify(["local-completion", environmentId, threadId]);

export function localCompletionNotificationRequest(
  environmentId: string,
  thread: LocalCompletionThread,
  title: string,
) {
  return {
    identifier: localCompletionNotificationId(environmentId, thread.id),
    content: {
      title,
      body: thread.title,
      sound: "default",
      data: {
        localCompletion: true,
        environmentId,
        threadId: thread.id,
        runId: thread.runId,
        completedAt: thread.completedAt ?? null,
        deepLink: `/threads/${encodeURIComponent(environmentId)}/${encodeURIComponent(thread.id)}`,
      },
    },
    trigger: { channelId: "agent-alerts" },
  } satisfies NotificationRequestInput;
}

type PresentedAlerts = ReadonlyArray<{
  readonly request: {
    readonly identifier: string;
    readonly content: { readonly data?: Readonly<Record<string, unknown>> };
  };
}>;

export function readLocalCompletionNotificationIds(
  presented: PresentedAlerts,
  environmentId: string,
  lookup: (threadId: string) => LocalCompletionThread | undefined,
): string[] {
  return presented.flatMap(({ request }) => {
    const data = request.content.data;
    if (
      data?.localCompletion !== true ||
      data.environmentId !== environmentId ||
      typeof data.threadId !== "string"
    )
      return [];
    const thread = lookup(data.threadId);
    if (thread?.visitedAt == null) return [];
    // Older APKs only included the run ID. Never use a later run's completion for those alerts.
    const completedAt =
      typeof data.completedAt === "number"
        ? data.completedAt
        : thread.runId != null && thread.runId === data.runId
          ? thread.completedAt
          : null;
    return completedAt != null && thread.visitedAt >= completedAt ? [request.identifier] : [];
  });
}

export function supersededLocalCompletionNotificationIds(
  presented: PresentedAlerts,
  environmentId: string,
  thread: LocalCompletionThread,
): string[] {
  const identifier = localCompletionNotificationId(environmentId, thread.id);
  return presented.flatMap(({ request }) => {
    const data = request.content.data;
    return request.identifier !== identifier &&
      data?.localCompletion === true &&
      data.environmentId === environmentId &&
      data.threadId === thread.id
      ? [request.identifier]
      : [];
  });
}

export interface LocalCompletionSnapshot {
  readonly generation: number;
  readonly live: boolean;
  readonly threads: ReadonlyArray<LocalCompletionThread>;
}
export function createLocalCompletionNotifications(options: {
  readonly canNotify: (environmentId: string) => boolean;
  readonly notify: (environmentId: string, thread: LocalCompletionThread) => void;
  readonly schedule?: (callback: () => void, delayMs: number) => () => void;
}) {
  const schedule =
    options.schedule ??
    ((callback, delayMs) => {
      const timer = setTimeout(callback, delayMs);
      return () => clearTimeout(timer);
    });
  const environments = new Map<
    string,
    {
      generation: number;
      previous: ReadonlyMap<string, LocalCompletionThread>;
      readonly handled: Map<string, string>;
      readonly pending: Map<string, () => void>;
    }
  >();
  const cancel = (environmentId: string, threadId?: string) => {
    const state = environments.get(environmentId);
    if (!state) return;
    for (const [id, stop] of state.pending) {
      if (threadId !== undefined && threadId !== id) continue;
      stop();
      state.pending.delete(id);
    }
  };
  return {
    observe(environmentId: string, snapshot: LocalCompletionSnapshot) {
      const previous = environments.get(environmentId);
      if (!snapshot.live) {
        cancel(environmentId);
        environments.delete(environmentId);
        return;
      }
      const next = new Map(snapshot.threads.map((thread) => [thread.id, thread]));
      if (!previous || previous.generation !== snapshot.generation) {
        cancel(environmentId);
        environments.set(environmentId, {
          generation: snapshot.generation,
          previous: next,
          handled: new Map(
            snapshot.threads.flatMap((thread) =>
              thread.completed && thread.runId !== null ? [[thread.id, thread.runId]] : [],
            ),
          ),
          pending: new Map(),
        });
        return;
      }
      for (const id of previous.previous.keys()) {
        if (!next.has(id)) {
          cancel(environmentId, id);
          previous.handled.delete(id);
        }
      }
      for (const thread of snapshot.threads) {
        const prior = previous.previous.get(thread.id);
        if (!thread.completed || thread.quiet || thread.runId !== prior?.runId)
          cancel(environmentId, thread.id);
        if (!thread.completed || thread.runId === null) continue;
        if (!prior || thread.quiet || !options.canNotify(environmentId)) {
          previous.handled.set(thread.id, thread.runId);
          cancel(environmentId, thread.id);
          continue;
        }
        if (previous.handled.get(thread.id) === thread.runId || previous.pending.has(thread.id))
          continue;
        const runId = thread.runId;
        previous.pending.set(
          thread.id,
          schedule(() => {
            previous.pending.delete(thread.id);
            previous.handled.set(thread.id, runId);
            const latest = previous.previous.get(thread.id);
            if (
              latest?.completed &&
              !latest.quiet &&
              latest.runId === thread.runId &&
              options.canNotify(environmentId)
            )
              options.notify(environmentId, latest);
          }, WORKING_EXIT_GRACE_MS),
        );
      }
      previous.previous = next;
    },
    forget(environmentId: string) {
      cancel(environmentId);
      environments.delete(environmentId);
    },
    dispose() {
      for (const environmentId of environments.keys()) cancel(environmentId);
      environments.clear();
    },
  };
}

export interface LocalCompletionCurrent {
  readonly generation: number;
  readonly live: boolean;
  readonly thread: LocalCompletionThread | undefined;
}

export async function presentLocalCompletionNotification(options: {
  readonly thread: LocalCompletionThread;
  readonly current: () => LocalCompletionCurrent;
  readonly canNotify: () => boolean;
  readonly permitted: () => Promise<boolean>;
  readonly configureChannel: () => Promise<void>;
  readonly schedule: (thread: LocalCompletionThread) => Promise<void>;
}) {
  const generation = options.current().generation;
  if (!(await options.permitted()) || !options.canNotify()) return;
  const current = options.current();
  if (
    !current.live ||
    current.generation !== generation ||
    current.thread?.runId !== options.thread.runId ||
    !current.thread.completed ||
    current.thread.quiet
  )
    return;
  await options.configureChannel();
  const latest = options.current();
  if (
    !options.canNotify() ||
    !latest.live ||
    latest.generation !== generation ||
    latest.thread?.runId !== options.thread.runId ||
    !latest.thread.completed ||
    latest.thread.quiet
  )
    return;
  await options.schedule(latest.thread);
}

export function localCompletionThread(
  environmentId: EnvironmentId,
  raw: OrchestrationV2ThreadShell,
): LocalCompletionThread {
  const thread = presentThreadShell(environmentId, raw);
  const completedAt = raw.latestRunCompletedAt?.epochMilliseconds ?? null;
  const visitedAt = raw.lastVisitedAt?.epochMilliseconds ?? null;
  return {
    id: raw.id,
    working: threadFollowsConnection(thread),
    runId: raw.latestRunId,
    title: raw.title,
    completedAt,
    visitedAt,
    completed:
      thread.latestRun?.status === "completed" &&
      thread.latestRun.completedAt !== null &&
      resolveThreadListStatus(thread) === "ready",
    quiet:
      (completedAt !== null && visitedAt !== null && visitedAt >= completedAt) ||
      raw.latestRunStopRequested === true ||
      raw.archivedAt !== null ||
      raw.deletedAt !== null,
  };
}

export function usesLocalCompletion(input: {
  readonly enabled: boolean;
  readonly pushRegistered: boolean;
  readonly publishesActivity: boolean | undefined;
}): boolean {
  return input.enabled && !(input.pushRegistered && input.publishesActivity !== false);
}

export function localCompletionAllowed(
  input: Parameters<typeof usesLocalCompletion>[0] & {
    readonly appState: string | null | undefined;
    readonly connected: boolean;
  },
): boolean {
  return input.appState === "background" && input.connected && usesLocalCompletion(input);
}
