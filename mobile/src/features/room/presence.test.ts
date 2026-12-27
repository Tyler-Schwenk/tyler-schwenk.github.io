import type { DjRoomPerson } from "@/app/opium-den/djApi";
import { queryClient } from "~/api/queries";
import { changeGuest, session, signedIn, signOut, type Identity } from "~/session/session";
import { fakeBackend, LOGIN } from "~/test/backend";
import { DANCERS } from "~/ui/dancers/dancers";
import { comeIn, lookFor, presence, sayInRoom } from "./presence";

const ME: Identity = { name: "moth", avatar: 3, photoId: null, ownerKey: "key", isMadeUp: false };
const TAKEN = { status: 403, body: { detail: "someone else is moth here right now" } };

function person(nickname: string, avatar: number): DjRoomPerson {
  return { nickname, avatar, photo_id: null };
}

describe("what they come in as", () => {
  it("their picture over everything", () => {
    expect(lookFor({ ...ME, photoId: 9 }, [])).toEqual({ photoId: 9 });
  });

  it("their dancer, even if that's them already in the room", () => {
    expect(lookFor(ME, [person("Moth", 3)])).toEqual({ avatar: 3 });
  });

  it("a free one when theirs is taken, or they never picked", () => {
    const everyoneBut5 = DANCERS.map((_, avatar) => person(`p${avatar}`, avatar)).filter(({ avatar }) => avatar !== 5);
    expect(lookFor(ME, everyoneBut5)).toEqual({ avatar: 5 });
    expect(lookFor({ ...ME, avatar: null }, [person("bo", 0)], () => 0)).toEqual({ avatar: 1 });
  });

  it("whatever the pi gives them when they've run out", () => {
    expect(lookFor(ME, DANCERS.map((_, avatar) => person(`p${avatar}`, avatar)))).toBeNull();
  });
});

describe("coming in", () => {
  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    signOut();
    presence.setState({ joined: null, turnedAway: null });
  });

  afterEach(() => queryClient.clear());

  it("swaps a guest's made-up name when someone has it", async () => {
    changeGuest({ name: "guest 1", avatar: null, isMadeUp: true });
    let tries = 0;
    fakeBackend({
      "GET /dj/room": { body: { people: [] } },
      "POST /dj/room": () => (++tries === 1 ? TAKEN : { body: { people: [] } }),
    });
    expect(await comeIn("tracepoint")).toBe(true);
    expect(session.getState().me.name).not.toBe("guest 1");
    expect(presence.getState().joined).toMatchObject({ room: "tracepoint", name: session.getState().me.name });
  });

  it("asks someone who picked their name instead of changing it", async () => {
    signedIn(LOGIN);
    fakeBackend({ "GET /dj/room": { body: { people: [] } }, "POST /dj/room": TAKEN });
    expect(await comeIn("tracepoint")).toBe(false);
    expect(presence.getState()).toMatchObject({ joined: null, turnedAway: "someone else is moth here right now." });
    await expect(sayInRoom("tracepoint", "hi")).rejects.toThrow("someone else is moth here right now");
  });

  it("lets them listen when the room's full", async () => {
    signedIn(LOGIN);
    fakeBackend({ "GET /dj/room": { body: { people: [] } }, "POST /dj/room": { status: 409, body: { detail: "the room's full" } } });
    expect(await comeIn("tracepoint")).toBe(true);
  });
});
