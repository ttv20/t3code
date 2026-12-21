import { useIsFocused } from "@react-navigation/native";
import { minuteTick, secondTick, durationClock } from "@t3tools/client-runtime/clock";
import { useSyncExternalStore, useMemo } from "react";

import { usePaneRole } from "../../components/ui/Pane";
import { useAppActive } from "../../lib/appState";

const subscribeNever = () => () => undefined;

/**
 * Retained routes stay mounted when hidden, so an ungated tick would keep
 * re-rendering them. Every visible label shares one module-level tick.
 */
export function useVisibleSecondClock(
  enabled: boolean,
  select?: (nowMs: number) => number,
  periodMs = 1000,
): number {
  return useVisibleClock(periodMs >= 60_000 ? minuteTick : secondTick, enabled, select);
}

export function useVisibleElapsedClock(startedAtMs: number | null): number {
  const clock = useMemo(
    () => (startedAtMs === null ? secondTick : durationClock(startedAtMs)),
    [startedAtMs],
  );
  return useVisibleClock(clock, startedAtMs !== null);
}

function useVisibleClock(
  clock: typeof secondTick | typeof minuteTick,
  enabled: boolean,
  select?: (nowMs: number) => number,
): number {
  const focused = useIsFocused();
  // The sidebar's route stays unfocused under the page beside it.
  const inSidebar = usePaneRole() === "sidebar";
  const appActive = useAppActive();
  const ticking = enabled && (focused || inSidebar) && appActive;

  const readSnapshot = () => {
    const value = clock.getSnapshot();
    const nowMs = typeof value === "number" ? value : Date.parse(`${value}:00Z`);
    return select ? select(nowMs) : nowMs;
  };
  // While paused the snapshot still reads the shared tick, so resuming shows
  // the current time rather than the one the clock stopped on.
  return useSyncExternalStore(
    ticking ? clock.subscribe : subscribeNever,
    readSnapshot,
    readSnapshot,
  );
}
