import type { NotificationResponse } from "expo-notifications";
import { linkFrom } from "./PushKeeper";

jest.mock("expo-notifications", () => ({ setNotificationHandler: jest.fn() }));

function tapped(data: unknown): NotificationResponse {
  return { notification: { request: { content: { data } } } } as unknown as NotificationResponse;
}

it("opens the page a notification's about, and never leaves the app", () => {
  expect(linkFrom(tapped({ link: "/room?room=tracepoint" }))).toBe("/room?room=tracepoint");
  expect(linkFrom(tapped({ link: "https://example.com" }))).toBeNull();
  expect(linkFrom(tapped(null))).toBeNull();
  expect(linkFrom(null)).toBeNull();
});
