"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  djLiveStartedMs,
  djLiveThumbUrl,
  djLiveTrackId,
  fetchDjStatus,
  findLiveStream,
  LIVE_ROOM_PARAM,
  LIVE_SECTION_PATH,
  type DjLiveStream,
  type DjRoomLook,
} from "@/app/opium-den/djApi";
import type { AudioPlayer } from "@/components/opium-den/useAudioPlayer";
import { useChatNickname, useDjChat } from "@/components/opium-den/useDjChat";
import { useNow } from "@/lib/useNow";
import { useRoomLook } from "@/components/opium-den/useRoomLook";
import { usePoll } from "@/lib/usePoll";
import { formatDuration } from "@/app/admin/format";
import { useCoverPlayerBar, useDenPlayer, useDenRoom, useOpenRoom, type DenRoom } from "./DenPlayerProvider";
import EqBars from "./EqBars";
import styles from "./hifi.module.css";
import LiveChat from "./LiveChat";
import LiveRoomList from "./LiveRoomList";
import LiveStatus from "./LiveStatus";
import LiveTrace, { LiveRoomStage, type LiveSeek } from "./LiveTrace";
import MinimizeButton from "./MinimizeButton";
import RoomEntry from "./RoomEntry";
import RoomPeople, { useLiveBubbles } from "./RoomPeople";
import SegmentText from "./SegmentText";
import SetArt from "./SetArt";
import { CastButton, GoLiveButton, PlayerNotice, VolumeControl } from "./PlayerControls";
import { PauseIcon, PlayIcon, SpinnerIcon } from "./playerIcons";

// faster than the live section's poll: in here, the listener count and going off air should show quickly
const ROOM_STATUS_POLL_INTERVAL_MS = 5000;
// the stage's clock: the set's trace creeping along, and chat bubbles going after their 30 s
const STAGE_TICK_MS = 1000;
const MS_PER_S = 1000;

/**
 * the play button for a room's stream, just its icon on phones.
 *
 * @param {object} props
 * @param {AudioPlayer} props.player - the site's shared player.
 * @param {DenRoom} props.room - the live room, whose listenLive starts the stream.
 * @param {DjLiveStream} props.stream - the room's live stream.
 * @returns {JSX.Element} the button.
 */
function StreamButton({ player, room, stream }: { player: AudioPlayer; room: DenRoom; stream: DjLiveStream }) {
  const current = player.track?.id === djLiveTrackId(stream.room);
  const playing = current && player.playing;
  const loading = current && player.loading;
  return (
    <button
      type="button"
      onClick={() => (playing ? player.pause() : room.listenLive(stream))}
      aria-label={playing ? "Pause the live stream" : "Play the live stream"}
      className={`${styles.tag} ${styles.tagRed} shrink-0`}
    >
      {loading ? <SpinnerIcon className="h-4 w-4" /> : playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
      <span className="hidden sm:inline">{playing ? "Pause" : "Listen"}</span>
    </button>
  );
}

/**
 * which room the page is: the one in ?room=, or with none asked for, the only one on air.
 *
 * @param {string | null} asked - ?room=, if any.
 * @param {DjLiveStream[]} streams - every live stream.
 * @returns {string | null} the room's name, or null when none's asked for and it's not just one on air.
 */
function pickRoom(asked: string | null, streams: DjLiveStream[]): string | null {
  if (asked) return asked;
  return streams.length === 1 ? streams[0].room : null;
}

/**
 * the opium den's live room, a live stream's full view, built around the people in it
 * and the chat. several djs can be on at once, each in their own room; ?room= says which
 * (/opium-den/live/room?room=tracepoint). without it, the page is the only room on air, a
 * list to pick from when several are, or off air with the alerts signup when none are.
 * a room is a compact header (the set's cover, "live room", who's on, how long and who's
 * listening, the play button, volume on desktop, a red edge while on air), the other
 * rooms that are live too, then the stage (the set's loudness trace, with a little
 * dancing character for everyone in the room standing along the bottom, name over their
 * head and a bubble when they talk; the trace is a seek bar for playing the set from
 * earlier on, with "go live" in the header while you're behind), and the chat filling the rest of the screen with its
 * box at the bottom. while live you pick a name and a look to come in (RoomEntry: a free
 * character or your own picture), and "change" in the chat brings it back. you can't
 * listen until you're in: coming in starts the stream, and the play button only shows
 * once you are. you're in while this page is open, and while you're listening from
 * anywhere (DenPlayerProvider keeps you in, and the stream itself does with the phone
 * locked), and your stay's saved so the set's page can show you there later. the room
 * is exactly one screen tall (less the player bar when a past set's playing, via
 * --den-bar-clearance), so on a phone the message box sits where your thumb is. while
 * this room's stream is what's playing, the player bar steps aside since this page has
 * the controls, and a minimize button shrinks it back to the bar. off air there's no
 * stage and no name to pick, just the room's last few hours of chat, still readable.
 * see website/docs/OPIUM_DEN.md.
 *
 * @returns {JSX.Element} the room.
 */
export default function LiveRoom() {
  const { data: status, error } = usePoll(fetchDjStatus, ROOM_STATUS_POLL_INTERVAL_MS);
  const streams = status?.streams ?? [];
  const roomName = pickRoom(useSearchParams().get(LIVE_ROOM_PARAM), streams);
  const stream = findLiveStream(status, roomName);
  const others = streams.filter((other) => other.room !== roomName);
  const trackId = roomName === null ? null : djLiveTrackId(roomName);
  const player = useDenPlayer();
  useCoverPlayerBar(trackId);
  const live = stream !== null;
  const liveLoaded = trackId !== null && player.track?.id === trackId;
  const streaming = live && liveLoaded && player.playing;
  const [nickname, setNickname] = useChatNickname();
  const chat = useDjChat(roomName);
  const [look, setLook] = useRoomLook();
  const [changing, setChanging] = useState(false);
  // a room's only open while its set's on, so off air nobody's in
  useOpenRoom(live ? roomName : null);
  const room = useDenRoom();
  const nowMs = useNow(STAGE_TICK_MS, live);
  const bubbles = useLiveBubbles(chat.messages, nowMs);
  const startMs = djLiveStartedMs(stream);
  const seek: LiveSeek | null =
    stream && startMs !== null
      ? {
          positionS: liveLoaded && player.rewound ? Math.min(player.currentTimeS, (nowMs - startMs) / MS_PER_S) : null,
          // playing already, it just moves; otherwise it starts from there
          onSeek: (seconds) => (streaming ? player.seekTo(seconds) : room.listenLive(stream, undefined, seconds)),
        }
      : null;
  // in you come once you've a name and a look the pi takes; "change" in the chat brings the way in back
  const showEntry = live && (!nickname || look === null || room.turnedAway !== null || changing);
  const enter = (name: string, nextLook: NonNullable<DjRoomLook>) => {
    setNickname(name);
    setLook(nextLook);
    setChanging(false);
    // coming in is asking to listen; changing your name or look while you are isn't.
    // straight from the tap, with what was just picked, so phones let it play
    if (stream && !changing && !streaming) room.listenLive(stream, { nickname: name, look: nextLook });
  };

  return (
    <main className="mx-auto flex h-[calc(100dvh-var(--den-bar-clearance,0px))] w-full max-w-4xl flex-col px-4 pb-4 sm:px-8 sm:pb-6">
      {/* the home button's row: it sits fixed top-left, so this just leaves it room */}
      <div className="flex h-20 shrink-0 items-center justify-end gap-4 sm:h-24">
        <Link href={LIVE_SECTION_PATH} className="font-den-mono text-[11px] uppercase transition-colors hover:text-den-accent-soft">
          &larr; Live from the den
        </Link>
        {liveLoaded && <MinimizeButton fallbackPath={LIVE_SECTION_PATH} />}
      </div>

      <header className="flex shrink-0 items-center gap-3 pb-1 sm:gap-5">
        <div className="relative shrink-0">
          <SetArt src={djLiveThumbUrl(stream)} dim={!live} className="h-12 w-12 sm:h-14 sm:w-14" />
          {streaming && <EqBars active={!player.loading} className="absolute bottom-1 right-1 h-2.5 w-2.5 text-den-accent" />}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className={`${styles.heading} truncate text-lg sm:text-2xl`}>{roomName === null && others.length > 1 ? "Live rooms" : "Live room"}</h1>
          {/* with no room picked and nobody on, the big "off air" below says it */}
          {(roomName !== null || others.length > 0) && (
            <LiveStatus streams={roomName === null ? others : stream ? [stream] : []} offAirNote={false} className="mt-1 text-[11px]" />
          )}
          {error && !status && <p className="mt-0.5 font-den-mono text-[11px] text-den-muted">{error}</p>}
        </div>
        {startMs !== null && (
          <span className="hidden sm:block">
            <SegmentText text={formatDuration((nowMs - startMs) / MS_PER_S)} className="h-10" />
          </span>
        )}
        {live && liveLoaded && player.rewound && <GoLiveButton player={player} />}
        {live && liveLoaded && <CastButton player={player} className="p-1" />}
        {live && liveLoaded && <VolumeControl player={player} className="hidden md:flex" />}
        {stream && (!showEntry || streaming) && <StreamButton player={player} room={room} stream={stream} />}
      </header>
      {live && liveLoaded && <PlayerNotice player={player} className="mt-1 font-den-mono text-[11px] text-den-accent-soft" />}

      {roomName === null ? (
        <NoRoomPicked streams={others} />
      ) : showEntry ? (
        // keyed so being turned away starts it over from what you had, with the reason
        <RoomEntry
          key={room.turnedAway ?? "entry"}
          room={roomName}
          initialName={nickname}
          initialLook={look}
          problem={room.turnedAway}
          onEnter={enter}
          onCancel={nickname && room.turnedAway === null ? () => setChanging(false) : undefined}
        />
      ) : (
        <>
          {others.length > 0 && <LiveRoomList title="Also live" streams={others} className="mt-3 shrink-0 sm:mt-4" />}
          {live && startMs !== null && seek && (
            <div className="mt-3 shrink-0 sm:mt-4">
              <LiveRoomStage room={roomName} startMs={startMs} nowMs={nowMs} seek={seek}>
                {room.people && <RoomPeople people={room.people} bubbles={bubbles} nickname={nickname} />}
              </LiveRoomStage>
            </div>
          )}
          {live && room.error && <p className="mt-1 font-den-mono text-[11px] text-den-muted">{room.error}</p>}
          <div className="mt-3 min-h-0 flex-1 sm:mt-4">
            <LiveChat live={live} djId={stream?.dj?.id ?? null} chat={chat} nickname={nickname} onChangeIdentity={() => setChanging(true)} />
          </div>
        </>
      )}
    </main>
  );
}

/**
 * the room page with no room picked: a list to pick from when several djs are on, or off
 * air with the alerts signup when nobody is.
 *
 * @param {object} props
 * @param {DjLiveStream[]} props.streams - every live stream.
 * @returns {JSX.Element} the list, or the off-air paper.
 */
function NoRoomPicked({ streams }: { streams: DjLiveStream[] }) {
  if (streams.length > 0) return <LiveRoomList title="Pick a room" streams={streams} className="mt-3 sm:mt-4" />;
  return (
    <div className="mt-3 sm:mt-4">
      <LiveTrace room={null} startMs={null} nowMs={0} />
    </div>
  );
}
