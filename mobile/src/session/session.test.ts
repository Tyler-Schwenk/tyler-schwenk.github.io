import * as SecureStore from "expo-secure-store";
import { fakeBackend, LOGIN, MEMBER } from "~/test/backend";
import { authedRequest, changeGuest, reloadMember, session, signedIn, signOut, startSession } from "./session";

const EXPIRED = { status: 401, body: { detail: "expired" } };

beforeEach(() => {
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  signOut();
});

it("starts as a made-up guest, and stays that one", async () => {
  await startSession();
  const { me, token, ready } = session.getState();
  expect(ready).toBe(true);
  expect(token).toBeNull();
  expect(me).toMatchObject({ isMadeUp: true, avatar: null });
  expect(me.name).toMatch(/^guest \d+$/);
  await startSession();
  expect(session.getState().me).toEqual(me);
});

it("is their profile once they're in, and the same guest again after logging out", () => {
  changeGuest({ name: "wanderer", avatar: 2, isMadeUp: false });
  const guest = session.getState().me;
  signedIn(LOGIN);
  expect(session.getState()).toMatchObject({ token: "a-token", member: MEMBER, me: { name: "moth fan", avatar: 3, ownerKey: MEMBER.owner_key } });
  // a guest's name changing underneath doesn't show while they're logged in
  changeGuest({ name: "someone", avatar: 2, isMadeUp: false });
  expect(session.getState().me.name).toBe("moth fan");
  changeGuest({ name: "wanderer", avatar: 2, isMadeUp: false });
  signOut();
  expect(session.getState()).toMatchObject({ token: null, member: null, me: guest });
});

it("opens as their profile with no connection, and stays logged in", async () => {
  signedIn(LOGIN);
  session.setState({ token: null, member: null });
  fakeBackend({ "POST /den/refresh": "offline" });
  await startSession();
  expect(session.getState()).toMatchObject({ token: "a-token", member: null, me: { name: "moth fan" } });
});

it("logs out when the login's run out, saying so", async () => {
  signedIn(LOGIN);
  fakeBackend({ "POST /den/refresh": EXPIRED });
  expect(await reloadMember()).toBe(false);
  expect(session.getState()).toMatchObject({ token: null, notice: "Your login ran out. Log in again to pick up where you were." });
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("den-account");
});

it("doesn't let an old login's failure end a new one", async () => {
  signedIn(LOGIN);
  fakeBackend({
    "GET /dj/sets": () => {
      signedIn({ ...LOGIN, access_token: "a-newer-token" });
      return EXPIRED;
    },
  });
  await expect(authedRequest("/dj/sets", "couldn't load your sets")).rejects.toThrow("expired");
  expect(session.getState().token).toBe("a-newer-token");
});
