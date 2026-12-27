import * as Crypto from "expo-crypto";
import {
  ChatNameTakenError,
  checkInDjRoom,
  djLiveTrack,
  fetchDjRoom,
  leaveDjRoom,
  sendDjChat,
  type DjLiveStream,
  type DjRoomLook,
  type DjRoomPerson,
} from "@/app/opium-den/djApi";
import { errorText } from "~/api/client";
import { queryClient, queryKeys } from "~/api/queries";
import { createStore, useStore } from "~/lib/store";
import { player } from "~/player/player";
import { changeGuest, makeGuest, session, type Identity } from "~/session/session";
import { DANCERS } from "~/ui/dancers/dancers";

// a made-up name's one in thousands, so if two in a row are taken something else is wrong
const GUEST_NAME_TRIES = 3;

type Joined = { room: string; name: string; ownerKey: string; look: DjRoomLook };

type PresenceState = {
  /** the room they last came into, and as who. they're in it while it's open or playing (RoomKeeper). */
  joined: Joined | null;
  /** the live room on screen. */
  openRoom: string | null;
  /** why the pi won't have them as they are: the name's taken, or they're banned. */
  turnedAway: string | null;
};

export const presence = createStore<PresenceState>({ joined: null, openRoom: null, turnedAway: null });

export function usePresence<S>(select: (state: PresenceState) => S): S {
  return useStore(presence, select);
}

/**
 * how someone comes into a room: as their picture, their dancer, or when that's taken (or
 * they never picked one) any that's free. null leaves it to the pi, for a room that's out of dancers.
 */
export function lookFor(me: Identity, people: DjRoomPerson[], random: () => number = Math.random): DjRoomLook {
  if (me.photoId !== null) return { photoId: me.photoId };
  const others = people.filter((person) => person.nickname.toLowerCase() !== me.name.toLowerCase());
  const taken = new Set(others.map((person) => person.avatar));
  if (me.avatar !== null && !taken.has(me.avatar)) return { avatar: me.avatar };
  const free = DANCERS.map((_, avatar) => avatar).filter((avatar) => !taken.has(avatar));
  return free.length > 0 ? { avatar: free[Math.floor(random() * free.length)] } : null;
}

/**
 * puts them in a room under their name and look. false if the pi won't have them as they
 * are (turnedAway says why). anything else going wrong, like a full stage, doesn't stop
 * them: they can still listen.
 */
export async function comeIn(room: string): Promise<boolean> {
  for (let tries = 1; ; tries++) {
    const { me } = session.getState();
    try {
      const look = lookFor(me, await fetchDjRoom(room));
      const people = await checkInDjRoom(room, me.name, me.ownerKey, look);
      queryClient.setQueryData(queryKeys.room(room), people);
      presence.setState({ joined: { room, name: me.name, ownerKey: me.ownerKey, look }, turnedAway: null });
      return true;
    } catch (err) {
      if (!(err instanceof ChatNameTakenError)) {
        console.warn(`couldn't check in to ${room}, listening anyway`, err);
        presence.setState({ joined: { room, name: me.name, ownerKey: me.ownerKey, look: null } });
        return true;
      }
      if (!me.isMadeUp || tries >= GUEST_NAME_TRIES) {
        presence.setState({ turnedAway: errorText(err) });
        return false;
      }
      changeGuest({ name: makeGuest().name, avatar: null, isMadeUp: true });
    }
  }
}

function isJoined(room: string, me: Identity): boolean {
  const { joined } = presence.getState();
  return joined?.room === room && joined.ownerKey === me.ownerKey && joined.name === me.name;
}

/** what the stream's url asks to come in as. the pi swaps a taken dancer for a free one. */
function streamLook(look: DjRoomLook): NonNullable<DjRoomLook> {
  return look ?? { avatar: 0 };
}

/**
 * plays a room's stream, coming into the room first since it only plays for someone in it.
 * atS is seconds since the set started, or leave it out for live. false if they were turned away.
 */
export async function listenLive(stream: DjLiveStream, atS?: number): Promise<boolean> {
  if (!isJoined(stream.room, session.getState().me) && !(await comeIn(stream.room))) return false;
  const { me } = session.getState();
  const look = streamLook(presence.getState().joined?.look ?? null);
  const listenerId = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, me.ownerKey);
  player.play(djLiveTrack(stream, { id: listenerId, nickname: me.name, look }), atS);
  return true;
}

/** sends a chat message, coming into the room if they were only watching. */
export async function sayInRoom(room: string, content: string): Promise<void> {
  const { me } = session.getState();
  if (!isJoined(room, me)) await comeIn(room);
  const { turnedAway } = presence.getState();
  if (turnedAway !== null) throw new Error(turnedAway);
  await sendDjChat(room, me.name, content, me.ownerKey);
  await queryClient.invalidateQueries({ queryKey: queryKeys.chat(room) });
}

/** checks in again, to stay in. */
export async function stayIn({ room, name, ownerKey, look }: Joined): Promise<void> {
  try {
    const people = await checkInDjRoom(room, name, ownerKey, look);
    queryClient.setQueryData(queryKeys.room(room), people);
  } catch (err) {
    if (err instanceof ChatNameTakenError) await comeIn(room);
    // anything else gets another go at the next check-in
  }
}

export function leaveRoom({ room, ownerKey }: Joined): void {
  leaveDjRoom(room, ownerKey);
}
