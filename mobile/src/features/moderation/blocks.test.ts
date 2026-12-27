import { withoutBlocked } from "./blocks";

const MESSAGES = [{ id: 1, author_id: "a" }, { id: 2, author_id: "b" }, { id: 3, author_id: null }, { id: 4 }];

it("hides everything from someone blocked, and nothing else", () => {
  expect(withoutBlocked(MESSAGES, [{ authorId: "a", name: "moth" }]).map(({ id }) => id)).toEqual([2, 3, 4]);
  expect(withoutBlocked(MESSAGES, [])).toBe(MESSAGES);
});
