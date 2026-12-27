import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react-native";
import { queryClient } from "~/api/queries";
import { adoptMember, signedIn, signOut } from "~/session/session";
import { fakeBackend, LOGIN, MEMBER } from "~/test/backend";
import { comeIn, presence } from "./presence";
import { RoomKeeper } from "./RoomKeeper";

const ROOM = "tracepoint";
const STREAM = { room: ROOM, started_at: null, listeners: 1, set_id: 1, image_id: null, dj: null };
const EMPTY_ROOM = { body: { people: [] } };

let backend: ReturnType<typeof fakeBackend>;
const looks = () => backend.calls.filter(({ route }) => route === "POST /dj/room").map(({ body }) => body);
const lefts = () => backend.routes().filter((route) => route === "POST /dj/room/leave").length;

beforeEach(async () => {
  signOut();
  signedIn(LOGIN);
  queryClient.clear();
  backend = fakeBackend({
    "GET /dj/status": { body: { live: true, listeners: 1, streams: [STREAM] } },
    "GET /dj/room": EMPTY_ROOM,
    "POST /dj/room": EMPTY_ROOM,
    "POST /dj/room/leave": { status: 204 },
  });
  presence.setState({ joined: null, openRoom: ROOM, turnedAway: null });
  await render(
    <QueryClientProvider client={queryClient}>
      <RoomKeeper />
    </QueryClientProvider>
  );
  await waitFor(() => expect(queryClient.getQueryData(["status"])).toBeDefined());
  await act(() => comeIn(ROOM));
});

afterEach(() => queryClient.clear());

it("a new picture changes them in the room straight away", async () => {
  await act(() => adoptMember({ ...MEMBER, photo_id: 9 }));
  await waitFor(() => expect(looks().at(-1)).toMatchObject({ photo_id: 9, avatar: null }));
});

it("leaves when the room's closed, and comes back in as they were", async () => {
  await act(() => presence.setState({ openRoom: null }));
  expect(lefts()).toBe(1);
  await act(() => presence.setState({ openRoom: ROOM }));
  expect(looks().at(-1)).toMatchObject({ nickname: "moth fan", avatar: 3 });
});

it("doesn't go back in as who they used to be", async () => {
  await act(() => presence.setState({ openRoom: null }));
  await act(() => adoptMember({ ...MEMBER, photo_id: 9 }));
  const before = looks().length;
  await act(() => presence.setState({ openRoom: ROOM }));
  expect(looks()).toHaveLength(before);
});
