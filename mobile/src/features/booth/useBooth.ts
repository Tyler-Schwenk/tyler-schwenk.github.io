import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { isDjOn, type DjGuestMe } from "@/app/opium-den/djApi";
import { djSetupItems } from "@/components/opium-den/djSetup";
import type { Member } from "~/api/den";
import { useDjStatus, useMySets } from "~/api/queries";
import { adoptMember, authedRequest } from "~/session/session";

// often enough to see butt connect, or being let in, without pulling down to refresh
const SETUP_POLL_MS = 10_000;

/** how things stand in a dj's booth. until their first set it keeps checking for being let in and butt connecting. */
export function useBooth(dj: DjGuestMe) {
  const focused = useIsFocused();
  const { data: status } = useDjStatus();
  const sets = useMySets(dj.id);
  const streams = status?.streams ?? [];
  const ownStream = streams.find((stream) => stream.dj?.id === dj.id) ?? null;
  const joinedStream = ownStream === null ? (streams.find((stream) => isDjOn(stream, dj.id)) ?? null) : null;
  // a set someone added them to doesn't mean their own stream's set up
  const hasOwnSet = sets.data?.some((set) => set.dj?.id === dj.id) ?? false;
  const played = ownStream !== null || hasOwnSet;
  const settingUp = !dj.is_admin_dj && sets.data !== undefined && !hasOwnSet;
  useQuery({
    queryKey: ["booth-account"],
    queryFn: async () => {
      const member = await authedRequest<Member>("/den/me", "couldn't load your booth");
      adoptMember(member);
      return member;
    },
    enabled: focused && settingUp,
    refetchInterval: SETUP_POLL_MS,
  });
  return { status, streams, ownStream, joinedStream, sets, played, settingUp, setup: djSetupItems(dj, played) };
}
