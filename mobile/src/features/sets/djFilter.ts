import { djsOn, type DjGuest, type DjSet } from "@/app/opium-den/djApi";

export type DjOption = { dj: DjGuest; count: number };

/** everyone who's played one of these sets and how many, most sets first. a b2b counts for each of them. */
export function djOptions(sets: DjSet[]): DjOption[] {
  const byId = new Map<number, DjOption>();
  for (const dj of sets.flatMap(djsOn)) {
    byId.set(dj.id, { dj, count: (byId.get(dj.id)?.count ?? 0) + 1 });
  }
  return [...byId.values()].sort((a, b) => b.count - a.count || a.dj.name.localeCompare(b.dj.name));
}
