import { useCallback, useEffect, useState } from "react";

/**
 * what a fullscreen viewer is showing, or null when it's closed. opening adds a history
 * entry so the phone's back button closes the viewer instead of leaving the page behind it.
 */
export function useViewerState<T>() {
  const [item, setItem] = useState<T | null>(null);

  useEffect(() => {
    const handlePopState = () => setItem(null);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const open = (next: T) => {
    window.history.pushState(null, "", window.location.href);
    setItem(next);
  };

  const close = useCallback(() => {
    setItem(null);
    window.history.back();
  }, []);

  return { item, setItem, open, close };
}
