import { MIN_KEPT_S, moveEdge, toTenths } from "./trim";

const DURATION_S = 1000;
const ALL = { startS: 0, endS: DURATION_S };

it("moves one end and leaves the other", () => {
  expect(moveEdge(ALL, "start", 40, DURATION_S)).toEqual({ startS: 40, endS: DURATION_S });
  expect(moveEdge(ALL, "end", 900, DURATION_S)).toEqual({ startS: 0, endS: 900 });
});

it("stays inside the set, and keeps as much as the backend asks", () => {
  expect(moveEdge(ALL, "start", -5, DURATION_S).startS).toBe(0);
  expect(moveEdge(ALL, "end", 2000, DURATION_S).endS).toBe(DURATION_S);
  expect(moveEdge(ALL, "start", 990, DURATION_S).startS).toBe(DURATION_S - MIN_KEPT_S);
  expect(moveEdge({ startS: 500, endS: 900 }, "end", 510, DURATION_S).endS).toBe(500 + MIN_KEPT_S);
});

it("rounds to a tenth", () => {
  expect(toTenths(12.3456)).toBe(12.3);
});
