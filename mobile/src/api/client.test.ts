import { fakeBackend } from "~/test/backend";
import { request } from "./client";

it("sends json with the login, and reads an empty answer as nothing", async () => {
  const { calls } = fakeBackend({ "PUT /den/push": { status: 204 } });
  await expect(request("/den/push", "couldn't", { method: "PUT", json: { a: 1 }, token: "t" })).resolves.toBeUndefined();
  expect(calls[0]).toMatchObject({ body: { a: 1 }, headers: { Authorization: "Bearer t", "Content-Type": "application/json" } });
});

it("names a url-encoded form, which a phone's fetch doesn't", async () => {
  const { calls } = fakeBackend({ "POST /den/login": { body: {} } });
  await request("/den/login", "couldn't", { method: "POST", form: new URLSearchParams({ username: "a b" }) });
  expect(calls[0]).toMatchObject({ body: "username=a+b", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
});

it.each([
  ["the backend's own reason", { status: 409, body: { detail: "that name's taken" } }, "that name's taken"],
  ["the first thing wrong with a form", { status: 422, body: { detail: [{ msg: "Value error, too short" }] } }, "couldn't save: too short"],
  ["too many tries", { status: 429 }, "couldn't save: too many tries from here. wait a minute and try again."],
  ["anything else", { status: 502 }, "couldn't save: the den answered 502. try again in a bit."],
])("says %s", async (_, answer, message) => {
  fakeBackend({ "GET /x": answer });
  await expect(request("/x", "couldn't save")).rejects.toThrow(message);
});

it("says to check the connection when it can't get through", async () => {
  fakeBackend({ "GET /x": "offline" });
  await expect(request("/x", "couldn't save")).rejects.toThrow("couldn't save: can't reach the den. check your connection and try again.");
});
