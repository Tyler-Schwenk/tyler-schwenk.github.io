import { redirectSystemPath } from "../../app/+native-intent";
import { go } from "./go";

jest.mock("./go", () => ({ go: jest.fn() }));

const SET = "https://opiumden.live/set?id=3&t=90";

it("opens the app on a site link's page", () => {
  expect(redirectSystemPath({ path: SET, initial: true })).toBe("/set?id=3&t=90");
  expect(redirectSystemPath({ path: "https://opiumden.live", initial: true })).toBe("/");
  expect(redirectSystemPath({ path: "https://opiumden.live/#archive", initial: true })).toBe("/archive");
  expect(go).not.toHaveBeenCalled();
});

it("goes there itself when the app's already open", () => {
  expect(redirectSystemPath({ path: SET, initial: false })).toBeNull();
  expect(go).toHaveBeenCalledWith("/set?id=3&t=90");
});

it("leaves the app's own links to the router", () => {
  expect(redirectSystemPath({ path: "opiumden://you", initial: false })).toBe("opiumden://you");
});
