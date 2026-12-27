import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { savePushSettings, turnPushOff } from "~/api/den";
import { createStore, useStore } from "~/lib/store";
import { readSaved, save } from "~/lib/storage";
import { session } from "~/session/session";
import { GREEN } from "~/theme/theme";

const PUSH_KEY = "den-push";
// the backend sends to this channel (LIVE_CHANNEL in app/den_push.py)
const LIVE_CHANNEL = "live";

type PushState = {
  /** this phone's address at expo, null while notifications are off. */
  token: string | null;
  /** hear about every dj, not just the ones in djIds. */
  allDjs: boolean;
  djIds: number[];
  /** they've turned the home page's offer down. */
  isOfferHidden: boolean;
};

export const push = createStore<PushState>({ token: null, allDjs: false, djIds: [], isOfferHidden: false });

function change(next: Partial<PushState>): void {
  push.setState(next);
  save(PUSH_KEY, push.getState());
}

export function usePush<S>(select: (state: PushState) => S): S {
  return useStore(push, select);
}

export async function loadPush(): Promise<void> {
  const saved = await readSaved<PushState>(PUSH_KEY);
  if (saved) push.setState(saved);
}

/** asks the phone for permission if it hasn't been asked, then for this phone's push token. */
async function getPushToken(): Promise<string> {
  if (!Device.isDevice) throw new Error("notifications only work on a real phone, not an emulator.");
  if (Platform.OS === "android") {
    // android only asks for permission once there's a channel
    await Notifications.setNotificationChannelAsync(LIVE_CHANNEL, {
      name: "DJs going live",
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: GREEN.ink,
    });
  }
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error("notifications are turned off for this app. turn them on in your phone's settings, then try again.");
  const projectId: unknown = Constants.expoConfig?.extra?.eas?.projectId;
  if (typeof projectId !== "string") throw new Error("this build of the app can't get notifications yet, it's missing its expo project id.");
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** hears about every dj, or only some. asks the phone for permission the first time. nothing's kept if it fails. */
export async function hearAbout(choice: { allDjs: boolean; djIds: number[] }): Promise<void> {
  const token = push.getState().token ?? (await getPushToken());
  await savePushSettings({ token, all_djs: choice.allDjs, dj_ids: choice.djIds }, session.getState().token);
  change({ token, ...choice });
}

export async function stopPush(): Promise<void> {
  const { token } = push.getState();
  if (token !== null) await turnPushOff(token);
  change({ token: null, allDjs: false, djIds: [] });
}

export function hidePushOffer(): void {
  change({ isOfferHidden: true });
}

/** follows a dj, or stops. */
export async function setFollowing(djId: number, following: boolean): Promise<void> {
  const { allDjs, djIds } = push.getState();
  const others = djIds.filter((id) => id !== djId);
  await hearAbout({ allDjs, djIds: following ? [...others, djId] : others });
}

/**
 * sends this phone's choices again, on every start and login: expo can change a phone's
 * token, and the pi needs to know whose dj account this phone hears about.
 */
export async function syncPush(): Promise<void> {
  const saved = push.getState();
  if (saved.token === null) return;
  try {
    const token = await getPushToken();
    await savePushSettings({ token, all_djs: saved.allDjs, dj_ids: saved.djIds }, session.getState().token);
    if (token !== saved.token) change({ token });
  } catch (err) {
    console.warn("couldn't renew this phone's notifications, it'll try again next start", err);
  }
}
