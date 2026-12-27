import * as Notifications from "expo-notifications";
import { signedIn, signOut } from "~/session/session";
import { fakeBackend, LOGIN } from "~/test/backend";
import { hearAbout, push, setFollowing, stopPush, syncPush } from "./push";

const TOKEN = "ExponentPushToken[phone]";
const SAVED = { "PUT /den/push": { status: 204 }, "POST /den/push/off": { status: 204 } };

jest.mock("expo-device", () => ({ isDevice: true }));
jest.mock("expo-constants", () => ({ expoConfig: { extra: { eas: { projectId: "a-project" } } } }));
jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4 },
  setNotificationChannelAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: "ExponentPushToken[phone]" })),
}));

beforeEach(() => {
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  signOut();
  push.setState({ token: null, allDjs: false, djIds: [] });
});

it("needs no account to hear about everyone", async () => {
  const { calls } = fakeBackend(SAVED);
  await hearAbout({ allDjs: true, djIds: [] });
  expect(calls[0].body).toEqual({ token: TOKEN, all_djs: true, dj_ids: [] });
  expect(calls[0].headers.Authorization).toBeUndefined();
  expect(push.getState()).toMatchObject({ token: TOKEN, allDjs: true });
});

it("stays off when the phone says no, or the backend can't be told", async () => {
  jest.mocked(Notifications.requestPermissionsAsync).mockResolvedValueOnce({ granted: false } as Notifications.NotificationPermissionsStatus);
  fakeBackend(SAVED);
  await expect(hearAbout({ allDjs: true, djIds: [] })).rejects.toThrow("turned off for this app");
  fakeBackend({ "PUT /den/push": "offline" });
  await expect(hearAbout({ allDjs: true, djIds: [] })).rejects.toThrow("can't reach the den");
  expect(push.getState().token).toBeNull();
});

it("follows djs one at a time, and unfollows them", async () => {
  fakeBackend(SAVED);
  await setFollowing(4, true);
  await setFollowing(9, true);
  await setFollowing(4, false);
  expect(push.getState().djIds).toEqual([9]);
});

it("registers again as whoever logged in, but only if they'd turned it on", async () => {
  const { calls } = fakeBackend(SAVED);
  await syncPush();
  expect(calls).toEqual([]);
  await hearAbout({ allDjs: false, djIds: [4] });
  signedIn(LOGIN);
  await syncPush();
  expect(calls.at(-1)).toMatchObject({ body: { token: TOKEN, dj_ids: [4] }, headers: { Authorization: "Bearer a-token" } });
});

it("turns off on the backend first, so a phone that says it's off is", async () => {
  fakeBackend(SAVED);
  await hearAbout({ allDjs: true, djIds: [] });
  fakeBackend({ "POST /den/push/off": "offline" });
  await expect(stopPush()).rejects.toThrow("couldn't turn off notifications");
  expect(push.getState().token).toBe(TOKEN);
  fakeBackend(SAVED);
  await stopPush();
  expect(push.getState()).toMatchObject({ token: null, allDjs: false, djIds: [] });
});
