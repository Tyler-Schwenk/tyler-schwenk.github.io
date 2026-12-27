import { sentSummary } from "./AlertComposer";

it("says who got it, what it changed, and what didn't go through", () => {
  expect(sentSummary({ sent: 1, failed: [], labelled_set_id: null })).toBe("Sent to 1 person.");
  expect(sentSummary({ sent: 12, failed: [], failed_count: 1, labelled_set_id: 4 })).toBe(
    "Sent to 12 people. It's your set's title and description now too. The mail server turned away 1 address."
  );
});
