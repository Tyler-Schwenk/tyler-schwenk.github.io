import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";

/** the time, ticking every intervalMs while active and on the page in front. */
export function useNow(intervalMs: number, active = true): number {
  const ticking = useIsFocused() && active;
  const [nowMs, setNowMs] = useState(Date.now);
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNowMs(Date.now());
    tick();
    const timer = setInterval(tick, intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, ticking]);
  return nowMs;
}
