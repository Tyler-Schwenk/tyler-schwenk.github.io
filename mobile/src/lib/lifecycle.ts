import NetInfo from "@react-native-community/netinfo";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { player } from "~/player/player";
import { reloadMember } from "~/session/session";

// logins last 30 days from their last renewal
const LOGIN_RENEW_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** picks up where things were when the app or the connection comes back. */
export function useLifecycle(): void {
  useEffect(() => {
    let renewedAtMs = Date.now();
    const appState = AppState.addEventListener("change", (state) => {
      const isActive = state === "active";
      focusManager.setFocused(isActive);
      if (!isActive) return;
      player.onForeground();
      if (Date.now() - renewedAtMs < LOGIN_RENEW_INTERVAL_MS) return;
      renewedAtMs = Date.now();
      reloadMember();
    });
    const network = NetInfo.addEventListener((state) => {
      // null until it's been checked, which isn't the same as offline
      const isOnline = state.isConnected !== false;
      const isBack = isOnline && !onlineManager.isOnline();
      onlineManager.setOnline(isOnline);
      if (isBack) player.onOnline();
    });
    return () => {
      appState.remove();
      network();
    };
  }, []);
}
