import { formatDate, parseBackendTime } from "@/app/admin/format";
import { API_BASE } from "@/lib/api";
import { errorDetail, fetchJson, HTTP_TOO_MANY_REQUESTS, sendRequest, submitRequest } from "@/lib/http";

/**
 * types, fetchers and urls for the backend's /dj endpoints: the live stream, the
 * recorded sets (with their replayed chat, waveforms and cover images), guest djs and the
 * live room's chat, plus the live section's paths on its own site, opiumden.live (see
 * pi/docs/api.md#dj-stream).
 */

/** a guest dj, as their stream and sets carry them. tyler's own have none. */
export type DjGuest = {
  id: number;
  /** what the site calls them, like "Tracepoint". */
  name: string;
  /** their profile's address (djProfilePath) and their icecast mount, like "tracepoint". */
  handle: string;
  /** a bit about them, plain text with line breaks. */
  bio: string | null;
  /** their photo, null without one. changes with every upload. */
  photo_id: number | null;
};

/** a link on a guest dj's profile, like their soundcloud. */
export type DjGuestLink = {
  label: string;
  /** absolute http(s), the backend adds https:// to a bare domain. */
  url: string;
};

/** the setup steps only the dj can say are done (DjGuestSetupStep in the backend). */
export type DjSetupHandStep = "tailscale" | "sound" | "invite";

/**
 * a guest dj's own profile, as their booth gets it: plus their login, email, links, what
 * their butt needs to stream, and how far their setup's got.
 */
export type DjGuestMe = DjGuest & {
  username: string;
  /** without the slash, like "tracepoint". the same as their handle. */
  mount: string;
  email: string | null;
  links: DjGuestLink[];
  /** what butt sends to their mount, null until tyler approves them (and always for tyler's own). */
  stream_password: string | null;
  /** tyler's own profile, on the admin login: he streams to /live with icecast's own password. */
  is_admin_dj: boolean;
  /** tyler hasn't approved them yet: no invite or stream password, and nothing of theirs is public. */
  is_waiting: boolean;
  /** false while they're waiting, or once tyler's turned them off. optional: an older backend leaves it out. */
  is_active?: boolean;
  /** the reusable fart-pi share invite every guest gets, null while tyler hasn't set it or they're waiting. */
  tailscale_invite_url: string | null;
  /** the setup steps they've ticked off by hand. */
  setup_done: DjSetupHandStep[];
  /** when icecast first let their butt in, naive UTC, null until then. */
  first_connected_at: string | null;
  /** opens their photo while they're waiting, null otherwise. */
  photo_key: string | null;
};

/** a guest dj's public page: who they are, their links and every set they've played. */
export type DjGuestProfile = DjGuest & {
  links: DjGuestLink[];
  sets: DjSet[];
};

/** a guest dj, or someone asking to be one, as the DJ admin page lists them. */
export type DjGuestAdmin = {
  id: number;
  username: string;
  name: string;
  handle: string;
  email: string | null;
  signup_note: string | null;
  is_active: boolean;
  /** null while they're waiting. */
  approved_at: string | null;
  created_at: string;
  photo_id: number | null;
  has_stream_password: boolean;
  /** the shared fart-pi invite (the same for everyone), null while it isn't set or they're waiting. */
  tailscale_invite_url: string | null;
};

/** someone making a guest dj account (POST /dj/guests/signup). */
export type DjGuestSignup = {
  name: string;
  handle: string;
  email: string;
  password: string;
  note: string;
};

// match the backend's limits (app/schemas/dj.py and dj_guests.py)
export const DJ_GUEST_NAME_MAX_LENGTH = 40;
export const DJ_GUEST_BIO_MAX_LENGTH = 1000;
export const DJ_GUEST_HANDLE_MIN_LENGTH = 2;
export const DJ_GUEST_HANDLE_MAX_LENGTH = 30;
export const DJ_GUEST_PASSWORD_MIN_LENGTH = 8;
export const DJ_GUEST_NOTE_MAX_LENGTH = 1000;
export const DJ_GUEST_MAX_LINKS = 6;
export const DJ_GUEST_LINK_LABEL_MAX_LENGTH = 40;
export const DJ_GUEST_LINK_URL_MAX_LENGTH = 500;
/** DJ_GUEST_HANDLE_PATTERN in the backend: lowercase letters, digits and dashes, no dash at either end. */
export const DJ_GUEST_HANDLE_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

/**
 * where a guest's butt sends: icecast on fart-pi, reached over tailscale (port 8010 is
 * LAN and tailnet only). see pi/docs/services/dj-stream.md.
 */
export const DJ_STREAM_SERVER = {
  host: "fart-pi.taila4ff35.ts.net",
  port: 8010,
  user: "source",
} as const;

/**
 * one dj on air, in their own live room, as /dj/status lists them. several can be on at
 * once (see pi/docs/services/dj-stream.md).
 */
export type DjLiveStream = {
  /** the room's name: their mount without the slash, like "tracepoint" ("live" for tyler's). */
  room: string;
  /** when butt connected, naive UTC. null if icecast didn't say. */
  started_at: string | null;
  /** how many people the relay is serving this room right now. */
  listeners: number;
  /** the set being recorded, null for the moment before it starts. */
  set_id: number | null;
  /** that set's cover image, null until one's uploaded. */
  image_id: number | null;
  /** the dj on air, null for tyler's /live before he has a dj profile. */
  dj: DjGuest | null;
  /** the djs playing with them, in the order added. optional: a backend from before b2b sets leaves it out. */
  co_djs?: DjGuest[];
};

/** who's on air, as /dj/status sends it. */
export type DjStreamStatus = {
  /** anyone's on air. */
  live: boolean;
  /** how many people the relay is serving, every room together. */
  listeners: number;
  /** each live room, the earliest to go live first. empty off air. */
  streams: DjLiveStream[];
};

/** a finished recorded set. times are naive UTC. */
export type DjSet = {
  id: number;
  title: string | null;
  /** notes added from the DJ admin page, plain text with line breaks. */
  description: string | null;
  started_at: string;
  ended_at: string;
  duration_s: number;
  size_bytes: number;
  /** its cover image, null when it hasn't got one. changes with every upload. optional like DjStreamStatus's. */
  image_id?: number | null;
  /** the guest dj who played it, null for tyler's. optional like image_id. */
  dj?: DjGuest | null;
  /** the djs who played it with them, in the order added. optional like DjLiveStream's. */
  co_djs?: DjGuest[];
  /** hidden from everyone but its djs and tyler. only they ever get one that's private. */
  is_private?: boolean;
  /** opens a private set's audio and cover urls, null for a public one. */
  access_key?: string | null;
};

/** who played a set or is on a stream: its own dj, and any added to it. */
export type DjCredits = Pick<DjSet, "dj" | "co_djs">;

/** a message in the live room's chat. created_at is naive UTC. */
export type DjChatMessage = {
  id: number;
  nickname: string;
  content: string;
  created_at: string;
  /** who sent it, the same as on their dancer. null for older messages, left out by an older backend. */
  author_id?: string | null;
};

/** a message from during a recorded set, placed on its timeline. */
export type DjSetChatMessage = DjChatMessage & {
  /** how far into the recording it belongs, in seconds. */
  offset_s: number;
};

/**
 * someone's stay in the live room during a recorded set, on its timeline. older sets,
 * from before stays were saved, have one per chatter, from their first message to the end.
 */
export type DjSetVisit = {
  nickname: string;
  /** their number in the room. under ROOM_CHARACTER_COUNT it's their character. */
  avatar: number;
  /** the photo they stood in as, null for a character. */
  photo_id: number | null;
  /** like DjChatMessage's. */
  author_id?: string | null;
  /** when they came in, seconds into the recording. */
  from_s: number;
  /** when they left, seconds into the recording. */
  to_s: number;
};

/** a set's loudness over time, evenly spread over the whole set. */
export type DjSetWaveform = {
  /** each 0 to 1, 1 being the loudest moment. */
  peaks: number[];
};

/** the live set's loudness so far, measured as it streams. */
export type DjLiveTrace = {
  live: boolean;
  /** how many seconds of the set each bar covers. */
  interval_s: number;
  /** oldest first, each 0 to 1, 1 being the loudest moment so far. empty off air. */
  peaks: number[];
};

/** a live room's stream, for an <audio> element. it only plays for someone in that room (see djLiveTrack). */
export const DJ_LIVE_URL = `${API_BASE}/dj/live`;

/** the live stream url's param for playing it from earlier on in the set: seconds since it started. */
export const DJ_LIVE_AT_PARAM = "at_s";

/**
 * a live room's stream's player id, so every page agrees which room's stream is playing.
 *
 * @param {string} room - the room's name.
 * @returns {string} like "live-tracepoint".
 */
export function djLiveTrackId(room: string): string {
  return `live-${room}`;
}

/** the live section's front page. it and every path below are on opiumden.live (DEN_SITE_URL), not the main site. */
export const LIVE_SECTION_PATH = "/";

/** the front page's list of past sets, by its id on it. */
export const ARCHIVE_SECTION_ID = "archive";
export const ARCHIVE_PATH = `${LIVE_SECTION_PATH}#${ARCHIVE_SECTION_ID}`;

export const ARTISTS_PATH = "/artists";
export const ABOUT_PATH = "/about";

/** the live room page: a stream's own page, with its chat. ?room= picks which. */
export const LIVE_ROOM_PATH = "/room";

/** the live room page's query param naming the room. */
export const LIVE_ROOM_PARAM = "room";

/**
 * the site link to a live room.
 *
 * @param {string} room - the room's name.
 * @returns {string} like "/room?room=tracepoint".
 */
export function liveRoomPath(room: string): string {
  return `${LIVE_ROOM_PATH}?${LIVE_ROOM_PARAM}=${encodeURIComponent(room)}`;
}

/**
 * one room's live stream out of the status.
 *
 * @param {DjStreamStatus | null} status - latest status.
 * @param {string | null} room - the room's name.
 * @returns {DjLiveStream | null} the stream, or null when that room's off air (or it's unknown yet).
 */
export function findLiveStream(status: DjStreamStatus | null, room: string | null): DjLiveStream | null {
  if (room === null) return null;
  return status?.streams.find((stream) => stream.room === room) ?? null;
}

/** tyler's dj admin: sets, alerts, guest djs, chat and room pictures. only works signed in as the admin. */
export const DJ_ADMIN_PATH = "/admin";

/** the page that replays one recorded set with its chat, picked by ?id=. */
export const SET_PAGE_PATH = "/set";

/**
 * the site link to a set's replay page.
 *
 * @param {number} setId - the set's id.
 * @returns {string} like "/set?id=3".
 */
export function djSetPagePath(setId: number): string {
  return `${SET_PAGE_PATH}?id=${setId}`;
}

/** the chat endpoint: GET for the room, POST to send, DELETE /{id} to moderate. */
export const DJ_CHAT_PATH = "/dj/chat";

// match the backend's limits (MAX_DJ_CHAT_* in schemas.py)
export const DJ_CHAT_NICKNAME_MAX_LENGTH = 24;
export const DJ_CHAT_MESSAGE_MAX_LENGTH = 280;
const HTTP_FORBIDDEN = 403;

/** a chat send turned away because another browser is already chatting under that name this set. */
export class ChatNameTakenError extends Error {
  /**
   * @param {string} message - the backend's reason, ready to show.
   */
  constructor(message: string) {
    super(message);
    this.name = "ChatNameTakenError";
  }
}

/** the admin api path for the set list and each set (renaming, deleting). */
export const DJ_SETS_PATH = "/dj/sets";

/**
 * the key=... query param that opens a private set's audio or cover, since an <audio>
 * or <img> can't send a login.
 *
 * @param {string | null | undefined} accessKey - the set's access_key, null for a public one.
 * @returns {string[]} the param, or none for a public set.
 */
function accessKeyParams(accessKey: string | null | undefined): string[] {
  return accessKey ? [`key=${encodeURIComponent(accessKey)}`] : [];
}

/**
 * the mp3 for a recorded set.
 *
 * @param {number} setId - the set's id.
 * @param {string | null} [accessKey] - a private set's access_key.
 * @returns {string} absolute url, seekable.
 */
export function djSetAudioUrl(setId: number, accessKey?: string | null): string {
  const query = accessKeyParams(accessKey).join("&");
  return `${API_BASE}${DJ_SETS_PATH}/${setId}/audio${query ? `?${query}` : ""}`;
}

/**
 * the admin api path for a set's cover image: PUT a file to set it, DELETE to take it off.
 *
 * @param {number} setId - the set's id.
 * @returns {string} like "/dj/sets/3/image".
 */
export function djSetImagePath(setId: number): string {
  return `${DJ_SETS_PATH}/${setId}/image`;
}

/**
 * the admin api path for trimming a set: POST the part to keep ({ start_s, end_s }).
 *
 * @param {number} setId - the set's id.
 * @returns {string} like "/dj/sets/3/trim".
 */
export function djSetTrimPath(setId: number): string {
  return `${DJ_SETS_PATH}/${setId}/trim`;
}

/**
 * the admin api path for a set's waveform, fetched with the page's login so a private
 * set's works too.
 *
 * @param {number} setId - the set's id.
 * @returns {string} like "/dj/sets/3/waveform".
 */
export function djSetWaveformPath(setId: number): string {
  return `${DJ_SETS_PATH}/${setId}/waveform`;
}

/**
 * the api path for one dj added to a set: PUT to add them, DELETE to take them off.
 *
 * @param {number} setId - the set's id.
 * @param {number} djId - the dj's id.
 * @returns {string} like "/dj/sets/3/djs/2".
 */
export function djSetCoDjPath(setId: number, djId: number): string {
  return `${DJ_SETS_PATH}/${setId}/djs/${djId}`;
}

/**
 * a set's cover image. the image id goes in the query so each upload gets its own url,
 * which the backend lets browsers cache for good.
 *
 * @param {number} setId - the set's id.
 * @param {number} imageId - the image's id, from the set or the live status.
 * @param {boolean} [thumbnail] - the ~400 px version, for lists and the player.
 * @param {string | null} [accessKey] - a private set's access_key.
 * @returns {string} absolute url.
 */
export function djSetImageUrl(setId: number, imageId: number, thumbnail = false, accessKey?: string | null): string {
  const params = [`v=${imageId}`, ...(thumbnail ? ["thumbnail=true"] : []), ...accessKeyParams(accessKey)];
  return `${API_BASE}${djSetImagePath(setId)}?${params.join("&")}`;
}

/**
 * the dj booth: one page for logging in or making an account (then your booth), and the
 * setup guide. `?join` opens it on making an account. tyler gets his booth through the
 * admin login.
 */
export const BOOTH_PATH = "/booth";
export const BOOTH_JOIN_PARAM = "join";
export const BOOTH_JOIN_PATH = `${BOOTH_PATH}?${BOOTH_JOIN_PARAM}`;
/** a password reset email's link lands on the booth with its token here (app/dj_password_reset.py's RESET_QUERY_PARAM). */
/** where a dj's password email links to (the booth), and a member's (their own page), both with this. */
export const BOOTH_RESET_PARAM = "reset";
export const MEMBER_RESET_PATH = "/reset";
export const BOOTH_GUIDE_PATH = `${BOOTH_PATH}/guide`;

/** a dj's public page, found by ?name=<handle>. */
export const DJ_PROFILE_PATH = "/dj";

/**
 * a dj's public page.
 *
 * @param {string} handle - their handle, like "tracepoint".
 * @returns {string} like "/dj?name=tracepoint".
 */
export function djProfilePath(handle: string): string {
  return `${DJ_PROFILE_PATH}?name=${encodeURIComponent(handle)}`;
}

/** the guest dj endpoints: signup, login, their own profile (/me), public profiles and photos (/{id}/photo). */
export const DJ_GUESTS_PATH = "/dj/guests";
export const DJ_GUEST_LOGIN_PATH = `${DJ_GUESTS_PATH}/login`;
/** a dj's own profile. */
/** the same for members, who have a profile in the phone app. */
export const DEN_PATH = "/den";
export const DJ_GUEST_ME_PATH = `${DJ_GUESTS_PATH}/me`;

/**
 * a guest dj's photo. the photo id goes in the query so each upload gets its own url,
 * cached for good like set covers.
 *
 * @param {number} guestId - the guest's id.
 * @param {number} photoId - the photo's id.
 * @param {boolean} [thumbnail] - the ~400 px version.
 * @param {string | null} [key] - their photo_key, while they're waiting.
 * @returns {string} absolute url.
 */
export function djGuestPhotoUrl(guestId: number, photoId: number, thumbnail = false, key?: string | null): string {
  const params = [`v=${photoId}`, ...(thumbnail ? ["thumbnail=true"] : []), ...accessKeyParams(key)];
  return `${API_BASE}${DJ_GUESTS_PATH}/${guestId}/photo?${params.join("&")}`;
}

/**
 * the logged-in dj's own photo thumbnail, which needs its key while they're waiting.
 *
 * @param {DjGuestMe} me - the dj.
 * @returns {string | null} the url, or null without a photo.
 */
export function djOwnPhotoUrl(me: DjGuestMe): string | null {
  return me.photo_id === null ? null : djGuestPhotoUrl(me.id, me.photo_id, true, me.photo_key);
}

/**
 * a guest dj's photo thumbnail, which stands in for a cover on their sets without one.
 *
 * @param {DjGuest | null | undefined} dj - the guest, if it's a guest's.
 * @returns {string | null} the url, or null for tyler's or a guest without a photo.
 */
function djGuestThumbUrl(dj: DjGuest | null | undefined): string | null {
  return dj?.photo_id == null ? null : djGuestPhotoUrl(dj.id, dj.photo_id, true);
}

/**
 * a set's cover thumbnail: its cover, or its guest dj's photo if it hasn't got one.
 *
 * @param {DjSet} set - the set.
 * @returns {string | null} the url, or null.
 */
export function djSetThumbUrl(set: DjSet): string | null {
  return set.image_id == null ? djGuestThumbUrl(set.dj) : djSetImageUrl(set.id, set.image_id, true, set.access_key);
}

/** what goes between djs playing together in a byline. */
export const DJ_B2B_SEPARATOR = " b2b ";

/**
 * everyone who played a set or is on a stream, its own dj first, then the ones added.
 *
 * @param {DjCredits} credits - the set or live stream.
 * @returns {DjGuest[]} the djs, none for a set from before its dj had a profile.
 */
export function djsOn(credits: DjCredits): DjGuest[] {
  return [...(credits.dj ? [credits.dj] : []), ...(credits.co_djs ?? [])];
}

/**
 * whether a dj played a set or is on a stream, on their own or added to someone else's.
 *
 * @param {DjCredits} credits - the set or live stream.
 * @param {number} djId - the dj's id.
 * @returns {boolean} true if they're one of its djs.
 */
export function isDjOn(credits: DjCredits, djId: number): boolean {
  return djsOn(credits).some((dj) => dj.id === djId);
}

/**
 * who played a set or the stream, for a byline.
 *
 * @param {DjCredits} credits - the set or live stream.
 * @returns {string | null} like "Tracepoint" or "Tyler b2b Tracepoint", or null when it has no dj.
 */
export function djByline(credits: DjCredits): string | null {
  return djsOn(credits).map((dj) => dj.name).join(DJ_B2B_SEPARATOR) || null;
}

/**
 * the player's id for a set, so the list can tell which row is the one playing.
 *
 * @param {number} setId - the set's id.
 * @returns {string} like "set-3".
 */
export function djSetTrackId(setId: number): string {
  return `set-${setId}`;
}

/**
 * what a set's called on the page: its title, or when it was recorded if it hasn't got one.
 *
 * @param {DjSet} set - the set.
 * @returns {string} like "sunday warmup" or "Nov 18, 8:55 AM".
 */
export function djSetTitle(set: DjSet): string {
  return set.title || formatDate(set.started_at);
}

/**
 * a recorded set as something the player can play, opening out to its replay page.
 *
 * @param {DjSet} set - the set.
 * @returns {PlayerTrack} the track, keyed so the list and the set page agree it's the same one.
 */
export function djSetTrack(set: DjSet): PlayerTrack {
  const when = set.title ? formatDate(set.started_at) : "untitled set";
  const byline = djByline(set);
  return {
    id: djSetTrackId(set.id),
    title: djSetTitle(set),
    subtitle: byline ? `${byline} · ${when}` : when,
    src: djSetAudioUrl(set.id, set.access_key),
    live: false,
    liveRoom: null,
    liveStartedMs: null,
    href: djSetPagePath(set.id),
    artSrc: djSetThumbUrl(set),
  };
}

/**
 * when a live set started, if the status knows.
 *
 * @param {DjLiveStream | null} stream - the live stream, null off air.
 * @returns {number | null} ms since the epoch, or null off air or when it's unknown.
 */
export function djLiveStartedMs(stream: DjLiveStream | null): number | null {
  if (!stream?.started_at) return null;
  const ms = parseBackendTime(stream.started_at).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * a live stream's cover: the recording set's image if one's been uploaded, or else the
 * dj's photo.
 *
 * @param {DjLiveStream | null} stream - the live stream, null off air.
 * @returns {string | null} the thumbnail url, or null.
 */
export function djLiveThumbUrl(stream: DjLiveStream | null): string | null {
  if (!stream) return null;
  if (stream.set_id === null || stream.image_id === null) return djGuestThumbUrl(stream.dj);
  return djSetImageUrl(stream.set_id, stream.image_id, true);
}

/** who's listening live: what the stream's url carries so the pi can put them in the room. */
export type DjLiveListener = {
  /** this browser's listener id (useListenerId). */
  id: string;
  /** their chat name. */
  nickname: string;
  /** the character or picture they picked. */
  look: NonNullable<DjRoomLook>;
};

/**
 * a live room's stream as something the player can play, opening out to that room. the
 * pi only plays it for someone in the room, so the url carries which room and who's
 * listening: their listener id, name and look. that checks them in as it starts (or
 * brings them back), so pressing play anywhere comes straight in, and the pi keeps them in
 * while it plays.
 *
 * @param {DjLiveStream} stream - the live stream, for its room and cover image.
 * @param {DjLiveListener} listener - who's listening.
 * @returns {PlayerTrack} the track, djLiveTrackId of its room whatever set's on.
 */
export function djLiveTrack(stream: DjLiveStream, listener: DjLiveListener): PlayerTrack {
  const byline = djByline(stream);
  const params = new URLSearchParams({ room: stream.room, listener: listener.id, name: listener.nickname });
  if ("photoId" in listener.look) params.set("photo", String(listener.look.photoId));
  else params.set("avatar", String(listener.look.avatar));
  return {
    id: djLiveTrackId(stream.room),
    title: "Live from the den",
    subtitle: byline ? `${byline} live now` : "live now",
    src: `${DJ_LIVE_URL}?${params}`,
    live: true,
    liveRoom: stream.room,
    liveStartedMs: djLiveStartedMs(stream),
    href: liveRoomPath(stream.room),
    artSrc: djLiveThumbUrl(stream),
  };
}

/** something the player can play: a recorded set, the live stream, or a song from the library. */
export type PlayerTrack = {
  /** stable key, like "live" or "set-3". */
  id: string;
  title: string;
  /** second line, like the date or "live from the den". */
  subtitle: string;
  src: string;
  /**
   * the live stream: endless, with no length of its own. it can be played from earlier
   * on in the set (useAudioPlayer's seek), from the set's recording.
   */
  live: boolean;
  /** the live room it's the stream of, null for a recorded set. */
  liveRoom: string | null;
  /**
   * when the live stream started (ms since the epoch), the clock its seeking counts from:
   * the live edge is now minus this. null for a recorded set, and when the status didn't say.
   */
  liveStartedMs: number | null;
  /** the site page that's this track's full view (a set's replay, the live room). */
  href: string;
  /** the library song it is. left out for a set or the stream. */
  songId?: number;
  /** cover art, square-ish, null for none (the player shows a placeholder). */
  artSrc: string | null;
};

/**
 * fetches json from the dj endpoints, or throws with what went wrong.
 *
 * @param {string} path - path under the api.
 * @param {string} action - what we were doing, for the error message.
 * @returns {Promise<T>} the parsed body.
 */
function fetchDjJson<T>(path: string, action: string): Promise<T> {
  return fetchJson<T>(`${API_BASE}${path}`, { cache: "no-store" }, `couldn't ${action}`);
}

/**
 * who's on air right now, each in their own live room.
 *
 * @returns {Promise<DjStreamStatus>} the status.
 */
export function fetchDjStatus(): Promise<DjStreamStatus> {
  return fetchDjJson<DjStreamStatus>("/dj/status", "check whether the stream is live");
}

/**
 * a guest dj's public page, with every set they've played.
 *
 * @param {string} handle - their handle.
 * @returns {Promise<DjGuestProfile>} their page.
 * @throws {ApiError} status 404 when there's no approved guest by that handle.
 */
export function fetchDjProfile(handle: string): Promise<DjGuestProfile> {
  return fetchDjJson<DjGuestProfile>(`${DJ_GUESTS_PATH}/profiles/${encodeURIComponent(handle)}`, "load this dj's page");
}

/**
 * every guest dj who's on, by name.
 *
 * @returns {Promise<DjGuest[]>} the guests.
 */
export function fetchDjProfiles(): Promise<DjGuest[]> {
  return fetchDjJson<DjGuest[]>(`${DJ_GUESTS_PATH}/profiles`, "load the guest djs");
}

/**
 * makes a guest dj account and logs it in. until tyler approves it, the login only opens
 * their own profile and setup.
 *
 * @param {DjGuestSignup} signup - name, handle, email, password and a note.
 * @returns {Promise<string>} their login's token. a taken handle throws an ApiError with a 409.
 */
export async function signUpAsGuestDj(signup: DjGuestSignup): Promise<string> {
  const res = await submitRequest(
    `${API_BASE}${DJ_GUESTS_PATH}/signup`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(signup) },
    {
      unreachable: "couldn't reach the pi. check your connection and try again.",
      rateLimited: "too many tries from here. wait a while and try again.",
      fallback: "that didn't go through. check each field (the email especially) and try again.",
    }
  );
  const body: { access_token: string } = await res.json();
  return body.access_token;
}

const RESET_MESSAGES = {
  unreachable: "couldn't reach the pi. check your connection and try again.",
  rateLimited: "too many tries from here. wait a while and try again, or message Tyler.",
};

/**
 * asks for a password reset link, by handle or email. the backend answers the same whether
 * or not anyone matched, so this resolving doesn't mean an email went out.
 *
 * @param {string} login - their handle (an @ in front is fine) or their email.
 * @returns {Promise<void>} resolves once it's asked.
 * @throws {ApiError} when the pi can't be reached or it's rate limited.
 */
export async function requestDjPasswordReset(login: string): Promise<void> {
  await submitRequest(
    `${API_BASE}${DJ_GUESTS_PATH}/password-reset`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ login }) },
    { ...RESET_MESSAGES, fallback: "that didn't go through. try again in a bit." }
  );
}

/**
 * sets a new password from a reset link's token. that spends the link, and logs them in.
 *
 * @param {string} path - whose password it is: DJ_GUESTS_PATH for a dj, DEN_PATH for a member.
 * @param {string} token - the token from the link's ?reset=.
 * @param {string} newPassword - the new password.
 * @returns {Promise<string>} a login token, like the login's.
 * @throws {ApiError} with the backend's reason (an expired or used link, a short password).
 */
export async function confirmPasswordReset(path: string, token: string, newPassword: string): Promise<string> {
  const res = await submitRequest(
    `${API_BASE}${path}/password-reset/confirm`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, new_password: newPassword }),
    },
    { ...RESET_MESSAGES, fallback: "couldn't set your new password. ask for a new link and try again." }
  );
  const body: { access_token: string } = await res.json();
  return body.access_token;
}

/**
 * every finished set, newest first.
 *
 * @returns {Promise<DjSet[]>} the sets.
 */
export function fetchDjSets(): Promise<DjSet[]> {
  return fetchDjJson<DjSet[]>(DJ_SETS_PATH, "load the past sets");
}

/**
 * one finished set.
 *
 * @param {number} setId - the set's id.
 * @returns {Promise<DjSet>} the set.
 */
export function fetchDjSet(setId: number): Promise<DjSet> {
  return fetchDjJson<DjSet>(`${DJ_SETS_PATH}/${setId}`, "load this set");
}

/**
 * the chat from while a set was live, each message placed on the set's timeline.
 *
 * @param {number} setId - the set's id.
 * @returns {Promise<DjSetChatMessage[]>} oldest first.
 */
export function fetchDjSetChat(setId: number): Promise<DjSetChatMessage[]> {
  return fetchDjJson<DjSetChatMessage[]>(`${DJ_SETS_PATH}/${setId}/chat`, "load this set's chat");
}

/**
 * who was in the live room while a set was on, each stay placed on the set's timeline.
 *
 * @param {number} setId - the set's id.
 * @returns {Promise<DjSetVisit[]>} in the order they came in.
 */
export function fetchDjSetPeople(setId: number): Promise<DjSetVisit[]> {
  return fetchDjJson<DjSetVisit[]>(`${DJ_SETS_PATH}/${setId}/people`, "load who was in the room");
}

/**
 * a set's waveform. the first request for an older set can take a few seconds while the
 * pi works it out.
 *
 * @param {number} setId - the set's id.
 * @returns {Promise<DjSetWaveform>} the peaks.
 */
export function fetchDjSetWaveform(setId: number): Promise<DjSetWaveform> {
  return fetchDjJson<DjSetWaveform>(djSetWaveformPath(setId), "load this set's waveform");
}

/**
 * a room query string, like "?room=tracepoint".
 *
 * @param {string} room - the room's name.
 * @returns {string} the query string.
 */
function roomQuery(room: string): string {
  return `?${new URLSearchParams({ room })}`;
}

/**
 * a live room's set's loudness so far, for the live monitor's trace. the bars start when
 * the recording did and run back to back.
 *
 * @param {string} room - the room's name.
 * @returns {Promise<DjLiveTrace>} the trace.
 */
export function fetchDjLiveTrace(room: string): Promise<DjLiveTrace> {
  return fetchDjJson<DjLiveTrace>(`/dj/live/trace${roomQuery(room)}`, "load the live trace");
}

/**
 * a live room's recent chat, oldest first, on air or not.
 *
 * @param {string} room - the room's name.
 * @returns {Promise<DjChatMessage[]>} up to the last 100 messages from the last few hours.
 */
export function fetchDjChat(room: string): Promise<DjChatMessage[]> {
  return fetchDjJson<DjChatMessage[]>(`${DJ_CHAT_PATH}${roomQuery(room)}`, "load the chat");
}

/**
 * why a chat send failed, in words a chatter can act on.
 *
 * @param {Response} response - the failed response.
 * @returns {Promise<string>} the reason.
 */
async function chatSendFailure(response: Response): Promise<string> {
  if (response.status === HTTP_TOO_MANY_REQUESTS) return "slow down a little, you're sending messages too fast.";
  const detail = await errorDetail(response);
  // the backend's own sentence for things like the chat being closed off air
  if (typeof detail === "string") return `${detail}.`;
  return `couldn't send that (the pi said ${response.status}). try again in a moment.`;
}


/**
 * sends a message to a live room's chat. only works while its stream's live. the first
 * send with a name in a set claims it for this browser's owner key, and for the rest of
 * that set only that key can use it in that room.
 *
 * @param {string} room - the room's name.
 * @param {string} nickname - the chatter's name.
 * @param {string} content - the message.
 * @param {string} ownerKey - this browser's secret key, which holds its name for the set.
 * @returns {Promise<DjChatMessage>} the stored message, with its id.
 * @throws {ChatNameTakenError} when someone else has the name this set.
 * @throws {Error} with a readable reason when it's off air, rate limited or invalid.
 */
export async function sendDjChat(room: string, nickname: string, content: string, ownerKey: string): Promise<DjChatMessage> {
  const response = await fetch(`${API_BASE}${DJ_CHAT_PATH}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room, nickname, content, owner_key: ownerKey }),
  });
  if (response.status === HTTP_FORBIDDEN) throw new ChatNameTakenError(await chatSendFailure(response));
  if (!response.ok) throw new Error(await chatSendFailure(response));
  return (await response.json()) as DjChatMessage;
}

/** the live room's who's-here endpoints: who's in (GET), check in (POST), leave (POST /leave), photos (/photos). */
export const DJ_ROOM_PATH = "/dj/room";

/** room photos: upload (POST), one photo (GET /{id}), and the admin's list (GET) and remove (DELETE /{id}). */
export const DJ_ROOM_PHOTOS_PATH = `${DJ_ROOM_PATH}/photos`;

/** someone in the live room, as /dj/room sends them. */
export type DjRoomPerson = {
  nickname: string;
  /** unique in the room. under ROOM_CHARACTER_COUNT it's their character; photos get numbers from there up. */
  avatar: number;
  /** the photo they're standing in as, null for a character. */
  photo_id: number | null;
  /** like DjChatMessage's. */
  author_id?: string | null;
};

/** how someone wants to look in the room: a character they picked, or a photo they uploaded. null leaves it to the pi. */
export type DjRoomLook = { avatar: number } | { photoId: number } | null;

/** an uploaded room photo, as the upload and the admin's list send it. */
export type DjRoomPhoto = {
  id: number;
  created_at: string;
};

/**
 * a room photo's url. ids are never reused, so it's cached for good.
 *
 * @param {number} photoId - the photo.
 * @returns {string} absolute url.
 */
export function djRoomPhotoUrl(photoId: number): string {
  return `${API_BASE}${DJ_ROOM_PHOTOS_PATH}/${photoId}`;
}

/**
 * who's in a live room right now, without coming in (for the way in's picker).
 *
 * @param {string} room - the room's name.
 * @returns {Promise<DjRoomPerson[]>} everyone in it, in the order they came in. empty off air.
 */
export async function fetchDjRoom(room: string): Promise<DjRoomPerson[]> {
  return (await fetchDjJson<{ people: DjRoomPerson[] }>(`${DJ_ROOM_PATH}${roomQuery(room)}`, "see who's in the room")).people;
}

/**
 * why a room check-in failed, in words someone can act on.
 *
 * @param {Response} response - the failed response.
 * @returns {Promise<string>} the reason.
 */
async function roomFailure(response: Response): Promise<string> {
  const detail = await errorDetail(response);
  if (typeof detail === "string") return `${detail}.`;
  return `couldn't get into the room (the pi said ${response.status}). it'll keep trying.`;
}

/**
 * puts this browser in a live room under its chat name and look (or keeps it there),
 * and gets back everyone in it. called every few seconds while you're in (useDjRoom);
 * stopping is how you leave, or leaveDjRoom to leave right away. it also claims the name
 * for the set, like a first chat message does. a room's only open while its stream's live.
 *
 * @param {string} room - the room's name.
 * @param {string} nickname - the chat name.
 * @param {string} ownerKey - this browser's secret key (the chat's).
 * @param {DjRoomLook} look - the character or photo asked for, or null to keep whatever they had.
 * @returns {Promise<DjRoomPerson[]>} everyone in the room, in the order they came in.
 * @throws {ChatNameTakenError} when someone else has the name or the character, or the photo's gone.
 * @throws {Error} with a readable reason when the room's full or closed, or the pi's unreachable.
 */
export async function checkInDjRoom(room: string, nickname: string, ownerKey: string, look: DjRoomLook): Promise<DjRoomPerson[]> {
  const response = await fetch(`${API_BASE}${DJ_ROOM_PATH}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      room,
      nickname,
      owner_key: ownerKey,
      avatar: look && "avatar" in look ? look.avatar : null,
      photo_id: look && "photoId" in look ? look.photoId : null,
    }),
  });
  if (response.status === HTTP_FORBIDDEN) throw new ChatNameTakenError(await roomFailure(response));
  if (!response.ok) throw new Error(await roomFailure(response));
  return ((await response.json()) as { people: DjRoomPerson[] }).people;
}

/**
 * uploads a picture to stand in a live room as. only works while someone's live.
 *
 * @param {File} file - the picture.
 * @param {string} ownerKey - this browser's secret key, which owns it.
 * @returns {Promise<DjRoomPhoto>} the stored photo, with its id.
 * @throws {Error} with a readable reason when it's too big, isn't a picture, or the room's closed.
 */
export async function uploadDjRoomPhoto(file: File, ownerKey: string): Promise<DjRoomPhoto> {
  const form = new FormData();
  form.append("file", file);
  form.append("owner_key", ownerKey);
  const response = await fetch(`${API_BASE}${DJ_ROOM_PHOTOS_PATH}`, { method: "POST", body: form });
  if (response.status === HTTP_TOO_MANY_REQUESTS) throw new Error("that's a lot of pictures -- wait a minute and try again.");
  if (!response.ok) throw new Error(await roomFailure(response));
  return (await response.json()) as DjRoomPhoto;
}

/**
 * takes this browser out of a live room right away. keepalive so it still goes out
 * while the page is closing. best effort: if it's lost, the check-ins just time out.
 *
 * @param {string} room - the room's name.
 * @param {string} ownerKey - this browser's secret key.
 */
export function leaveDjRoom(room: string, ownerKey: string): void {
  fetch(`${API_BASE}${DJ_ROOM_PATH}/leave`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room, owner_key: ownerKey }),
    keepalive: true,
  }).catch(() => {
    // it times out on the pi anyway
  });
}

/** the live alerts endpoints: signup, unsubscribe, and the admin's list and send. */
export const DJ_ALERTS_PATH = "/dj/alerts";

/** the site page that unsubscribes from an email's link, and signs people up otherwise. */
export const ALERTS_PAGE_PATH = "/alerts";

// match the backend (MAX_DJ_ALERT_*_LENGTH, MAX_EMAIL_LENGTH in schemas.py)
export const DJ_ALERT_EMAIL_MAX_LENGTH = 254;
export const DJ_ALERT_SUBJECT_MAX_LENGTH = 120;
export const DJ_ALERT_BODY_MAX_LENGTH = 2000;
/** the admin's blank subject: the backend fills in the dj it's about (default_alert_subject in routers/dj_alerts.py). */
export const DJ_ALERT_DEFAULT_SUBJECT = "<your set's dj, or the first on air>'s live in the den";

/**
 * a dj's default alert subject (DJ_ALERT_SUBJECT in routers/dj_alerts.py).
 *
 * @param {string} name - the dj's name.
 * @returns {string} like "Tracepoint's live in the den".
 */
export function djGuestAlertSubject(name: string): string {
  return `${name}'s live in the den`;
}

/** someone signed up for live alerts, as the DJ admin page lists them. times are naive UTC. */
export type DjAlertSubscriber = {
  id: number;
  email: string;
  /** on for every dj; when false, only the ones in followed_dj_ids. */
  all_djs: boolean;
  followed_dj_ids: number[];
  created_at: string;
};

/** how sending an alert went. */
export type DjAlertSendResult = {
  /** emails and phones together. */
  sent: number;
  /** how many of those were phones. optional like failed_count. */
  pushed?: number;
  /** addresses the mail server refused. always empty for a guest dj, who only gets the count. */
  failed: string[];
  /** how many the mail server refused. optional: a backend from before guest djs leaves it out. */
  failed_count?: number;
  /** the recording set the alert's subject and message were made the title and description of, if one was. */
  labelled_set_id: number | null;
};

/**
 * why a public alerts request failed, in words the visitor can act on.
 *
 * @param {Response} response - the failed response.
 * @returns {Promise<string>} the reason.
 */
async function alertsFailure(response: Response): Promise<string> {
  if (response.status === HTTP_TOO_MANY_REQUESTS) return "too many tries from here, wait a minute and try again.";
  const detail = await errorDetail(response);
  if (typeof detail === "string") return `${detail}.`;
  // pydantic's 422 for an address that doesn't look like one
  if (Array.isArray(detail)) return "that doesn't look like an email address.";
  return `something went wrong (the pi said ${response.status}). try again in a moment.`;
}

/**
 * posts to a public alerts endpoint, throwing a readable error when it fails.
 *
 * @param {string} path - path under /dj/alerts, with any query string.
 * @param {unknown} [body] - json body, if any.
 * @returns {Promise<Response>} the ok response.
 * @throws {Error} with a reason fit to show.
 */
async function postAlerts(path: string, body?: unknown): Promise<Response> {
  const response = await sendRequest(
    `${API_BASE}${DJ_ALERTS_PATH}${path}`,
    {
      method: "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    "couldn't reach the pi. check your connection and try again."
  );
  if (!response.ok) throw new Error(await alertsFailure(response));
  return response;
}

/**
 * signs an address up for live alerts, for every dj or only one. they're on the list
 * straight away, nothing's emailed, and it answers the same whether the address is new
 * or already on the list. signing up again only widens what they get.
 *
 * @param {string} email - the address.
 * @param {number | null} djId - only this dj's live sets; null for every dj.
 * @returns {Promise<void>} resolves once they're on the list.
 * @throws {Error} with a readable reason (bad address, rate limited, mail not set up).
 */
export async function signUpForDjAlerts(email: string, djId: number | null): Promise<void> {
  await postAlerts("/signup", { email, dj_id: djId });
}

/**
 * unsubscribes, from the token in an alert's link. fine to call twice.
 *
 * @param {string} token - the token.
 * @returns {Promise<void>} resolves once they're off the list.
 * @throws {Error} with a readable reason if the pi can't be reached.
 */
export async function unsubscribeFromDjAlerts(token: string): Promise<void> {
  await postAlerts(`/unsubscribe?token=${encodeURIComponent(token)}`);
}
