import type { DjGuest, DjSet } from "@/app/opium-den/djApi";
import { djOptions } from "./djFilter";

const TYLER = { id: 1, name: "Tyler" } as DjGuest;
const MOSS = { id: 2, name: "Moss" } as DjGuest;

function set(dj: DjGuest | null, co_djs: DjGuest[] = []): DjSet {
  return { dj, co_djs } as DjSet;
}

it("counts everyone's sets, a b2b for both of them, most first", () => {
  const options = djOptions([set(TYLER), set(MOSS, [TYLER]), set(null)]);
  expect(options.map(({ dj, count }) => [dj.name, count])).toEqual([["Tyler", 2], ["Moss", 1]]);
});
