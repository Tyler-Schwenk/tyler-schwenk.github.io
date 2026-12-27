import { Stack, useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAvoidingView, useKeyboardState } from "react-native-keyboard-controller";
import { useHeaderHeight } from "expo-router/react-navigation";
import { formatDuration, parseBackendTime, plural } from "@/app/admin/format";
import { djByline, djLiveTrackId, findLiveStream, type DjChatMessage, type DjLiveStream } from "@/app/opium-den/djApi";
import { liveBubbles, withFirstSeen } from "@/components/opium-den/roomStage";
import { errorText } from "~/api/client";
import { useDjStatus, useRoomChat, useRoomPeople } from "~/api/queries";
import { DjNames } from "~/features/artists/DjNames";
import { useBlocks, withoutBlocked } from "~/features/moderation/blocks";
import { go } from "~/lib/go";
import { player } from "~/player/player";
import { PlayerProblem } from "~/player/PlayerProblem";
import { useSession } from "~/session/session";
import { GAP } from "~/theme/theme";
import { Button, TextButton } from "~/ui/Button";
import { Card, Loading, Notice, Problem } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { pageStyles } from "~/ui/Screen";
import { SegmentText } from "~/ui/SegmentText";
import { Text } from "~/ui/Text";
import { ChatList } from "./ChatList";
import { Composer } from "./Composer";
import { LiveTrace } from "./LiveTrace";
import { People } from "./People";
import { presence, usePresence } from "./presence";
import { useLiveStream } from "./useLiveStream";

const STAGE_HEIGHT_PX = 210;

/** when each message was first seen here, so a bubble pops up when it arrives and goes 30 s later. */
function useBubbles(messages: DjChatMessage[], nowMs: number) {
  const [seen, setSeen] = useState<{ source: DjChatMessage[] | null; at: Map<number, number> }>({ source: null, at: new Map() });
  if (messages !== seen.source && (messages.length > 0 || seen.source !== null)) {
    setSeen({ source: messages, at: withFirstSeen(seen.source === null ? null : seen.at, messages, nowMs) });
  }
  return liveBubbles(messages, seen.at, nowMs);
}

function sentAt(message: DjChatMessage): string {
  return parseBackendTime(message.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function TurnedAway() {
  const turnedAway = usePresence((state) => state.turnedAway);
  if (turnedAway === null) return null;
  return (
    <Card urgent>
      <Text accessibilityRole="alert">{turnedAway}</Text>
      <TextButton label="change your name or dancer" onPress={() => go("/profile")} />
    </Card>
  );
}

function LiveRoom({ stream, messages, chatError }: { stream: DjLiveStream; messages: DjChatMessage[] | undefined; chatError: Error | null }) {
  const { room } = stream;
  const live = useLiveStream(stream);
  const blocked = useBlocks();
  const ownName = useSession((state) => state.me.name);
  const people = useRoomPeople(room, true);
  const typing = useKeyboardState((state) => state.isVisible);
  const chat = withoutBlocked(messages ?? [], blocked);
  const bubbles = useBubbles(messages ?? [], live.nowMs);

  return (
    <>
      <View style={styles.header}>
        <Cover uri={live.cover} size={52} />
        <View style={styles.who}>
          <DjNames credits={stream} variant="heading" numberOfLines={1} />
          <Text variant="small" tone="muted">
            {plural(stream.listeners, "listener")}
          </Text>
        </View>
        {live.elapsedS !== null && <SegmentText text={formatDuration(live.elapsedS)} height={26} label={`On for ${formatDuration(live.elapsedS)}`} />}
      </View>
      <View style={styles.controls}>
        <Button
          label={live.playing ? "Pause" : "Listen"}
          icon={live.playing ? "pause" : "play"}
          tone="red"
          filled={!live.playing}
          busy={live.loading}
          onPress={live.toggle}
          style={styles.control}
        />
        {live.rewoundToS !== null && <Button label="Go live" onPress={() => player.goLive()} style={styles.control} />}
      </View>
      <PlayerProblem trackId={djLiveTrackId(room)} />
      <TurnedAway />
      {live.startMs !== null && !typing && (
        <LiveTrace room={room} startMs={live.startMs} nowMs={live.nowMs} rewoundToS={live.rewoundToS} onSeek={live.seek} heightPx={STAGE_HEIGHT_PX}>
          <People people={withoutBlocked(people.data ?? [], blocked)} bubbles={bubbles} ownName={ownName} dance room={room} />
        </LiveTrace>
      )}
      {messages === undefined ? (
        <View style={styles.fill}>{chatError ? <Notice text={errorText(chatError)} bad /> : <Loading what="the chat" />}</View>
      ) : (
        <ChatList messages={chat} ownName={ownName} room={room} timeOf={sentAt} empty={<Text tone="muted">nobody&apos;s said anything yet. say hi.</Text>} />
      )}
      <Composer room={room} />
    </>
  );
}

/** the room with its dj gone: what was said is still there to read. */
function ClosedRoom({ messages }: { messages: DjChatMessage[] }) {
  const ownName = useSession((state) => state.me.name);
  const chat = withoutBlocked(messages, useBlocks());
  return (
    <>
      <Card>
        <Text>This room&apos;s off air. It opens again when the next set starts.</Text>
        <View style={styles.controls}>
          <Button label="Archive" onPress={() => go("/archive")} style={styles.control} />
          <Button label="Notify me" icon="bell" onPress={() => go("/notifications")} style={styles.control} />
        </View>
      </Card>
      <ChatList messages={chat} ownName={ownName} room={null} timeOf={sentAt} empty={<Text tone="muted">the room&apos;s quiet.</Text>} />
    </>
  );
}

/** a live room: who's on, the set so far with everyone in the room standing on it, and the chat. */
export function RoomScreen({ room }: { room: string }) {
  const { data: status, error, refetch } = useDjStatus(true);
  const stream = findLiveStream(status ?? null, room);
  const live = stream !== null;
  const chat = useRoomChat(room, live);
  const focused = useIsFocused();
  const headerHeight = useHeaderHeight();

  useEffect(() => {
    if (!focused || !live) return;
    presence.setState({ openRoom: room });
    return () => presence.setState({ openRoom: null });
  }, [focused, live, room]);

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.fill}>
      <Stack.Screen options={{ title: (stream && djByline(stream)) ?? "Live room" }} />
      <View style={[pageStyles.page, styles.room]}>
        {status === undefined ? (
          error ? <Problem message={errorText(error)} onRetry={refetch} /> : <Loading what="the room" />
        ) : stream ? (
          <LiveRoom stream={stream} messages={chat.data} chatError={chat.error} />
        ) : (
          <ClosedRoom messages={chat.data ?? []} />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  room: { flex: 1, gap: GAP.sm + 2, paddingTop: GAP.sm + 4 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  who: { flex: 1, minWidth: 0 },
  controls: { flexDirection: "row", gap: GAP.sm, marginHorizontal: -6 },
  control: { flex: 1 },
});
