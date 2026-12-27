import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { go } from "~/lib/go";
import { useSession } from "~/session/session";
import { syncPush } from "./push";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** where a tapped notification goes. only ever a page in the app. */
export function linkFrom(response: Notifications.NotificationResponse | null | undefined): string | null {
  const link = response?.notification.request.content.data?.link;
  return typeof link === "string" && link.startsWith("/") ? link : null;
}

/** keeps this phone's notifications registered, and opens what a tapped one's about. draws nothing. */
export function PushKeeper(): null {
  const token = useSession((state) => state.token);
  const response = Notifications.useLastNotificationResponse();
  const link = linkFrom(response);
  const openedId = response?.notification.request.identifier;

  useEffect(() => {
    syncPush();
  }, [token]);

  useEffect(() => {
    if (link === null) return;
    Notifications.clearLastNotificationResponse();
    go(link);
  }, [link, openedId]);

  return null;
}
