import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { session, signOut } from "~/session/session";
import { fakeBackend, LOGIN } from "~/test/backend";
import { JoinScreen } from "./JoinScreen";

jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn() }, Stack: { Screen: () => null }, useIsFocused: () => true }));

const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

beforeEach(() => {
  jest.mocked(router.back).mockClear();
  signOut();
});

it("makes a profile in two steps, saying what's missing", async () => {
  const { calls } = fakeBackend({ "POST /den/signup": { status: 201, body: LOGIN } });
  await render(<JoinScreen reason="chat" toLogIn={false} />);
  await type("Email", "moth");
  await press("Next");
  expect(screen.getByText("That doesn't look like an email address.")).toBeTruthy();
  expect(screen.getByText("At least 8 characters.")).toBeTruthy();

  await type("Email", " moth@example.com ");
  await type("Password", "password123");
  await press("Next");
  await press("Create profile");
  expect(screen.getByText("Pick a name.")).toBeTruthy();
  expect(calls).toEqual([]);

  await type("Name", " moth fan ");
  await press("Create profile");
  expect(calls[0].body).toMatchObject({ email: "moth@example.com", password: "password123", name: "moth fan" });
  expect(session.getState().me.name).toBe("moth fan");
  expect(router.back).toHaveBeenCalled();
});

it("stays put when the login's wrong", async () => {
  fakeBackend({ "POST /den/login": { status: 401, body: { detail: "wrong email or password" } } });
  await render(<JoinScreen reason={undefined} toLogIn />);
  await type("Email or DJ handle", "moth@example.com");
  await type("Password", "nope");
  await press("Log in");
  expect(screen.getByText("wrong email or password")).toBeTruthy();
  expect(session.getState().token).toBeNull();
  expect(router.back).not.toHaveBeenCalled();
});
