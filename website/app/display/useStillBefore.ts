"use client";

import { useCallback, useSyncExternalStore } from "react";

// the page is statically exported, so there's no clock at build time
const readFalseOnServer = () => false;

/**
 * Whether a moment is still in the future, re-rendering when it passes.
 * @param untilMs - Epoch ms, or null for never.
 * @returns True until untilMs.
 */
export function useStillBefore(untilMs: number | null): boolean {
  const subscribe = useCallback(
    (onPass: () => void) => {
      if (untilMs === null) return () => {};
      let timer: ReturnType<typeof setTimeout>;
      // a timer that fires a hair early just re-arms for the remaining ms
      const arm = () => {
        timer = setTimeout(() => {
          onPass();
          if (Date.now() < untilMs) arm();
        }, Math.max(0, untilMs - Date.now()));
      };
      arm();
      return () => clearTimeout(timer);
    },
    [untilMs]
  );
  const read = useCallback(() => untilMs !== null && Date.now() < untilMs, [untilMs]);
  return useSyncExternalStore(subscribe, read, readFalseOnServer);
}
