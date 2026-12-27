import { QueryClient, useQueries, useQuery } from "@tanstack/react-query";
import {
  DJ_SETS_PATH,
  djSetWaveformPath,
  fetchDjChat,
  fetchDjLiveTrace,
  fetchDjProfile,
  fetchDjProfiles,
  fetchDjRoom,
  fetchDjSets,
  fetchDjStatus,
  isDjOn,
  type DjSet,
  type DjSetChatMessage,
  type DjSetVisit,
  type DjSetWaveform,
} from "@/app/opium-den/djApi";
import { ApiError, HTTP_NOT_FOUND } from "@/lib/http";
import { authedRequest } from "~/session/session";

const STATUS_POLL_MS = 15_000;
const ROOM_POLL_MS = 5_000;
const TRACE_POLL_MS = 10_000;
// sets and pages change when a set ends or someone edits theirs
const LIST_POLL_MS = 60_000;
const STALE_MS = 10_000;
const RETRIES = 2;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: STALE_MS,
      // asking again won't bring back something that isn't there
      retry: (failures, err) => failures < RETRIES && !(err instanceof ApiError && err.status === HTTP_NOT_FOUND),
    },
  },
});

export const queryKeys = {
  status: ["status"],
  sets: ["sets"],
  mySets: ["my-sets"],
  set: (id: number) => ["set", id],
  room: (room: string) => ["room", room],
  chat: (room: string) => ["chat", room],
} as const;

/** who's on air. inRoom checks as often as a room needs. */
export function useDjStatus(inRoom = false) {
  return useQuery({ queryKey: queryKeys.status, queryFn: fetchDjStatus, refetchInterval: inRoom ? ROOM_POLL_MS : STATUS_POLL_MS });
}

export function useSets() {
  return useQuery({ queryKey: queryKeys.sets, queryFn: fetchDjSets, refetchInterval: LIST_POLL_MS });
}

/** every set the logged-in dj can see, their private ones too, less the ones they weren't on. */
export function useMySets(djId: number) {
  return useQuery({
    queryKey: queryKeys.mySets,
    queryFn: () => authedRequest<DjSet[]>(DJ_SETS_PATH, "couldn't load your sets"),
    select: (sets) => sets.filter((set) => isDjOn(set, djId)),
    refetchInterval: LIST_POLL_MS,
  });
}

export function useArtists() {
  return useQuery({ queryKey: ["artists"], queryFn: fetchDjProfiles, staleTime: LIST_POLL_MS });
}

export function useArtist(handle: string) {
  return useQuery({ queryKey: ["artist", handle], queryFn: () => fetchDjProfile(handle), refetchInterval: LIST_POLL_MS });
}

// asked for as whoever's logged in, so a dj can open their own private sets
export function useSet(id: number | null) {
  return useQuery({
    queryKey: queryKeys.set(id ?? 0),
    queryFn: () => authedRequest<DjSet>(`${DJ_SETS_PATH}/${id}`, "couldn't load this set"),
    enabled: id !== null,
  });
}

function waveformQuery(id: number) {
  return {
    queryKey: [...queryKeys.set(id), "waveform"],
    queryFn: () => authedRequest<DjSetWaveform>(djSetWaveformPath(id), "couldn't load the waveform"),
    staleTime: Infinity,
  };
}

function setChatQuery(id: number) {
  return {
    queryKey: [...queryKeys.set(id), "chat"],
    queryFn: () => authedRequest<DjSetChatMessage[]>(`${DJ_SETS_PATH}/${id}/chat`, "couldn't load this set's chat"),
    staleTime: LIST_POLL_MS,
  };
}

/** a finished set's waveform and chat, for drawing it. */
export function useSetTrace(id: number) {
  const [waveform, chat] = useQueries({ queries: [waveformQuery(id), setChatQuery(id)] });
  return { peaks: waveform.data?.peaks ?? null, waveformError: waveform.error, messages: chat.data ?? null, chatError: chat.error };
}

export function useSetPeople(id: number) {
  return useQuery({
    queryKey: [...queryKeys.set(id), "people"],
    queryFn: () => authedRequest<DjSetVisit[]>(`${DJ_SETS_PATH}/${id}/people`, "couldn't load who was in the room"),
    staleTime: LIST_POLL_MS,
  });
}

export function useLiveTrace(room: string) {
  return useQuery({ queryKey: ["trace", room], queryFn: () => fetchDjLiveTrace(room), refetchInterval: TRACE_POLL_MS });
}

/** a live room's chat. quick checks as often as you'd want when you're in there talking. */
export function useRoomChat(room: string, quick: boolean) {
  return useQuery({ queryKey: queryKeys.chat(room), queryFn: () => fetchDjChat(room), refetchInterval: quick ? ROOM_POLL_MS : STATUS_POLL_MS });
}

export function useRoomPeople(room: string, live: boolean) {
  return useQuery({ queryKey: queryKeys.room(room), queryFn: () => fetchDjRoom(room), refetchInterval: ROOM_POLL_MS, enabled: live });
}
