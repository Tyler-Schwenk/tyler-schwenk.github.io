import { Stack } from "expo-router";
import { useState } from "react";
import { djByline, findLiveStream, liveRoomPath } from "@/app/opium-den/djApi";
import { plural } from "@/app/admin/format";
import { errorText } from "~/api/client";
import { useDjStatus, useSets } from "~/api/queries";
import { ReplayCard } from "~/features/home/ReplayCard";
import { PushOffer } from "~/features/notifications/PushOffer";
import { go } from "~/lib/go";
import { Loading, Problem, Row, Section } from "~/ui/blocks";
import { Screen } from "~/ui/Screen";
import { SegmentText } from "~/ui/SegmentText";
import { Text } from "~/ui/Text";
import { RoomScreen } from "./RoomScreen";

// the room before it put its dj's name up here
function LiveTitle() {
  return <Stack.Screen options={{ title: "Live" }} />;
}

/** the live tab: straight into the room when one dj's on, a list to pick from when there's several, and off air otherwise. */
export function LiveTab() {
  const status = useDjStatus();
  const { data: sets } = useSets();
  const [room, setRoom] = useState<string | null>(null);
  const streams = status.data?.streams ?? [];
  // stays in the room it opened, even if someone else goes live too
  const stays = findLiveStream(status.data ?? null, room) !== null;
  const only = streams.length === 1 ? streams[0].room : null;
  if (!stays && only !== room) setRoom(only);

  if (room !== null) return <RoomScreen key={room} room={room} />;
  if (status.data === undefined) {
    return (
      <Screen>
        <LiveTitle />
        {status.error ? <Problem message={errorText(status.error)} onRetry={status.refetch} /> : <Loading what="the rooms" />}
      </Screen>
    );
  }
  if (streams.length > 0) {
    return (
      <Screen>
        <LiveTitle />
        <Section name="Pick a room">
          {streams.map((stream) => (
            <Row
              key={stream.room}
              icon="live"
              title={djByline(stream) ?? "Live room"}
              detail={plural(stream.listeners, "listener")}
              onPress={() => go(liveRoomPath(stream.room))}
            />
          ))}
        </Section>
      </Screen>
    );
  }
  return (
    <Screen onRefresh={status.refetch}>
      <LiveTitle />
      <SegmentText text="Off air" height={52} />
      <Text tone="muted">Nobody&apos;s on right now. When someone is, this is their room, with everyone listening and the chat.</Text>
      <PushOffer />
      <ReplayCard sets={sets ?? []} />
    </Screen>
  );
}
