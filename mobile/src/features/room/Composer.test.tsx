import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { queryClient } from "~/api/queries";
import { finishAsking } from "~/features/account/askForProfile";
import { signedIn, signOut } from "~/session/session";
import { fakeBackend, LOGIN } from "~/test/backend";
import { Composer } from "./Composer";
import { presence } from "./presence";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const box = () => screen.getByLabelText("Chat message");

beforeEach(async () => {
  signOut();
  presence.setState({ joined: null, turnedAway: null });
  (router.push as jest.Mock).mockClear();
  await render(<Composer room="tracepoint" />);
  await fireEvent.changeText(box(), " hello room ");
});

afterEach(() => queryClient.clear());

it("asks a guest for a profile only once they send, and keeps what they typed if they don't make one", async () => {
  const { calls } = fakeBackend({});
  expect(router.push).not.toHaveBeenCalled();
  const sending = fireEvent.press(screen.getByLabelText("Send"));
  expect(router.push).toHaveBeenCalledWith({ pathname: "/join", params: { reason: "chat" } });
  finishAsking();
  await sending;
  expect(calls).toEqual([]);
  expect(box().props.value).toBe(" hello room ");
});

it("sends it by itself once they've made one", async () => {
  const { calls } = fakeBackend({
    "GET /dj/room": { body: { people: [] } },
    "POST /dj/room": { body: { people: [] } },
    "POST /dj/chat": { status: 201, body: { id: 1 } },
  });
  const sending = fireEvent.press(screen.getByLabelText("Send"));
  signedIn(LOGIN);
  finishAsking();
  await sending;
  await waitFor(() => expect(box().props.value).toBe(""));
  expect(calls.at(-1)).toMatchObject({ route: "POST /dj/chat", body: { nickname: "moth fan", content: "hello room" } });
});

it("keeps the message and says why when it doesn't go through", async () => {
  await act(() => signedIn(LOGIN));
  fakeBackend({
    "GET /dj/room": { body: { people: [] } },
    "POST /dj/room": { body: { people: [] } },
    "POST /dj/chat": { status: 400, body: { detail: "that message has a word that isn't allowed here" } },
  });
  await fireEvent.press(screen.getByLabelText("Send"));
  expect(await screen.findByText(/a word that isn't allowed/)).toBeTruthy();
  expect(box().props.value).toBe(" hello room ");
});
