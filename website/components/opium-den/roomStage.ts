import { parseBackendTime } from "@/app/admin/format";
import type { DjChatMessage, DjRoomPerson, DjSetChatMessage, DjSetVisit } from "@/app/opium-den/djApi";

/** who stands where on a room's stage and what they're saying, shared by the site and the phone app. */

// how long a message stays up over its sender's head, live and in a replay
const BUBBLE_LIFETIME_MS = 30000;
const BUBBLE_LIFETIME_S = 30;
// the widest a person's spot gets, as % of the stage, so a small room stands together in the middle
const MAX_SPACING_PCT = 15;
// two bubbles closer than this (% across) would run into each other, so the second goes up a lane
const BUBBLE_CLASH_PCT = 24;
const PERCENT = 100;

/**
 * a message to show over someone's head. order is anything that sorts them oldest first
 * (when the page saw it live, or its spot in a replay), for drawing newer ones on top.
 */
export type RoomBubble = { id: number; content: string; order: number };
/** where a bubble goes: raised a lane to clear its neighbour's, and its stacking order (newest on top). */
export type BubbleSpot = { raised: boolean; layer: number };

/**
 * where each person stands, as % across the stage: evenly spread, but no further apart
 * than maxSpacingPct, centered.
 *
 * @param {number} count - how many people.
 * @returns {number[]} each one's spot.
 */
export function standingSpots(count: number, maxSpacingPct = MAX_SPACING_PCT): number[] {
  const spacing = Math.min(PERCENT / count, maxSpacingPct);
  const first = PERCENT / 2 - (spacing * (count - 1)) / 2;
  return Array.from({ length: count }, (_, i) => first + spacing * i);
}

/**
 * when each message was first seen, with any new ones added. the ones already there on the
 * first load (seen is null) count as seen when they were sent, so old ones don't all pop up
 * at once; later ones count from now, rather than trusting this clock against the pi's.
 */
export function withFirstSeen(seen: Map<number, number> | null, messages: DjChatMessage[], nowMs: number): Map<number, number> {
  const next = new Map(seen);
  for (const message of messages) {
    if (!next.has(message.id)) next.set(message.id, seen === null ? parseBackendTime(message.created_at).getTime() : nowMs);
  }
  return next;
}

/**
 * each person's latest message from the last 30 s, by lowercased name, since names match
 * ignoring case like the pi holds them.
 */
export function liveBubbles(messages: DjChatMessage[], firstSeen: Map<number, number>, nowMs: number): Map<string, RoomBubble> {
  const bubbles = new Map<string, RoomBubble>();
  for (const message of messages) {
    const seenMs = firstSeen.get(message.id);
    if (seenMs !== undefined && nowMs - seenMs < BUBBLE_LIFETIME_MS) {
      bubbles.set(message.nickname.toLowerCase(), { id: message.id, content: message.content, order: seenMs });
    }
  }
  return bubbles;
}

/**
 * a replay's bubbles: each person's latest message from the 30 s of the set before where
 * playback is, so they pop up and go with the recording, seeking included.
 *
 * @param {DjSetChatMessage[]} messages - the set's chat on its timeline, oldest first.
 * @param {number} positionS - where playback is.
 * @returns {Map<string, RoomBubble>} the bubbles, by lowercased name.
 */
export function replayBubbles(messages: DjSetChatMessage[], positionS: number): Map<string, RoomBubble> {
  const bubbles = new Map<string, RoomBubble>();
  for (const message of messages) {
    const ageS = positionS - message.offset_s;
    if (ageS >= 0 && ageS < BUBBLE_LIFETIME_S) {
      bubbles.set(message.nickname.toLowerCase(), { id: message.id, content: message.content, order: message.offset_s });
    }
  }
  return bubbles;
}

/**
 * who was in the room at a point in a recorded set, from its saved stays, in the order
 * they came in. someone with overlapping stays (they came back) only shows once.
 *
 * @param {DjSetVisit[]} visits - the set's stays, from GET /dj/sets/{id}/people.
 * @param {number} positionS - where playback is.
 * @returns {DjRoomPerson[]} the people there then.
 */
export function peopleAt(visits: DjSetVisit[], positionS: number): DjRoomPerson[] {
  const present = new Map<string, DjRoomPerson>();
  for (const visit of visits) {
    const key = visit.nickname.toLowerCase();
    if (visit.from_s <= positionS && positionS <= visit.to_s && !present.has(key)) {
      present.set(key, { nickname: visit.nickname, avatar: visit.avatar, photo_id: visit.photo_id, author_id: visit.author_id });
    }
  }
  return [...present.values()];
}

/**
 * stacks the bubbles so neighbours' don't sit on top of each other: going left to right,
 * one that's close to the last bubble on the bottom lane goes up a lane. a lone talker
 * always stays down by their head. newer bubbles draw over older ones, so the latest
 * thing said is always readable.
 *
 * @param {(RoomBubble | undefined)[]} bubbles - each person's bubble, in standing order.
 * @param {number[]} spots - where each person stands, % across.
 * @returns {(BubbleSpot | undefined)[]} each bubble's spot, undefined where there's no bubble.
 */
export function stackBubbles(bubbles: (RoomBubble | undefined)[], spots: number[]): (BubbleSpot | undefined)[] {
  const oldestFirst = bubbles.filter((bubble): bubble is RoomBubble => bubble !== undefined).sort((a, b) => a.order - b.order);
  let lastLowPct: number | null = null;
  return bubbles.map((bubble, i) => {
    if (!bubble) return undefined;
    const raised = lastLowPct !== null && spots[i] - lastLowPct < BUBBLE_CLASH_PCT;
    if (!raised) lastLowPct = spots[i];
    return { raised, layer: oldestFirst.indexOf(bubble) + 1 };
  });
}
