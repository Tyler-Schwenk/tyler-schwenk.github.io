import { DJ_SETS_PATH, djSetCoDjPath, djSetImagePath, djSetTrimPath, type DjGuest, type DjSet } from "@/app/opium-den/djApi";
import { queryClient, queryKeys } from "~/api/queries";
import { authedRequest } from "~/session/session";

type SetChange = { title: string; description: string } | { is_private: boolean };

/** loads a set again everywhere it's shown: its page, the lists, and the room if it's on air. */
async function refreshSet(id: number): Promise<void> {
  const keys = [queryKeys.set(id), queryKeys.mySets, queryKeys.sets, queryKeys.status, ["artist"]];
  await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export async function changeSet(id: number, change: SetChange): Promise<void> {
  await authedRequest<DjSet>(`${DJ_SETS_PATH}/${id}`, "couldn't save the set", { method: "PATCH", json: change });
  await refreshSet(id);
}

export async function deleteSet(id: number): Promise<void> {
  await authedRequest(`${DJ_SETS_PATH}/${id}`, "couldn't delete the set", { method: "DELETE" });
  queryClient.removeQueries({ queryKey: queryKeys.set(id) });
  await Promise.all([queryKeys.mySets, queryKeys.sets, ["artist"]].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

/** gives a set a cover, or with null takes it off. works on the one on air too. */
export async function changeCover(id: number, form: FormData | null): Promise<void> {
  if (form) await authedRequest(djSetImagePath(id), "couldn't upload the cover", { method: "PUT", form });
  else await authedRequest(djSetImagePath(id), "couldn't remove the cover", { method: "DELETE" });
  await refreshSet(id);
}

/** credits another dj with a set, or takes them off it. */
export async function changeCoDj(id: number, dj: Pick<DjGuest, "id" | "name">, isOn: boolean): Promise<void> {
  const failure = isOn ? `couldn't add ${dj.name} to the set` : `couldn't take ${dj.name} off the set`;
  await authedRequest(djSetCoDjPath(id, dj.id), failure, { method: isOn ? "PUT" : "DELETE" });
  await refreshSet(id);
}

export async function trimSet(id: number, startS: number, endS: number): Promise<void> {
  await authedRequest<DjSet>(djSetTrimPath(id), "couldn't trim the set", { method: "POST", json: { start_s: startS, end_s: endS } });
  await refreshSet(id);
}
