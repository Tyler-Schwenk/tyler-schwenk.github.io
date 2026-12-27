import { useState } from "react";
import { Pressable, Share, StyleSheet, View } from "react-native";
import { formatDate, formatDuration } from "@/app/admin/format";
import { djSetImageUrl, djSetPagePath, djSetThumbUrl, djSetTitle, djSetTrackId, djsOn, type DjSet } from "@/app/opium-den/djApi";
import { formatMoment, momentUrl } from "@/components/opium-den/momentLinks";
import { peopleAt, replayBubbles } from "@/components/opium-den/roomStage";
import { DEN_SITE_URL } from "@/lib/siteMetadata";
import { errorText } from "~/api/client";
import { useSet, useSetPeople, useSetTrace } from "~/api/queries";
import { DjNames } from "~/features/artists/DjNames";
import { useBlocks, withoutBlocked } from "~/features/moderation/blocks";
import { ChatList } from "~/features/room/ChatList";
import { People } from "~/features/room/People";
import { go } from "~/lib/go";
import { usePlayer } from "~/player/player";
import { PlayerProblem } from "~/player/PlayerProblem";
import { SkipButton } from "~/player/SkipButton";
import { useSession } from "~/session/session";
import { AMBER, GAP, PaletteContext, usePalette } from "~/theme/theme";
import { Button, TextButton } from "~/ui/Button";
import { Loading, Notice, Problem } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { pageStyles } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { Waveform } from "~/ui/Waveform";
import { useSetPlayer } from "./useSetPlayer";

const COVER_PX = 72;
const STAGE_HEIGHT_PX = 128;
const DESCRIPTION_LINES = 2;

/** where it'll start from before it's playing, and starting over instead. */
function StartNote({ sharedAtS, savedAtS, onStartOver }: { sharedAtS: number | null; savedAtS: number | null; onStartOver: () => void }) {
  if (sharedAtS !== null) return <Text variant="small" tone="muted">{`starts at ${formatMoment(sharedAtS)}, from the link`}</Text>;
  if (savedAtS === null) return null;
  return (
    <View style={styles.startNote}>
      <Text variant="small" tone="muted">{`picks up at ${formatMoment(savedAtS)}`}</Text>
      <TextButton label="start over" onPress={onStartOver} />
    </View>
  );
}

function About({ set }: { set: DjSet }) {
  const [open, setOpen] = useState(false);
  const bios = djsOn(set).filter((dj) => dj.bio);
  const words = [set.description, ...bios.map((dj) => `${dj.name}: ${dj.bio}`)].filter(Boolean).join("\n\n");
  if (!words) return null;
  return (
    <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      <Text variant="small" tone="muted" numberOfLines={open ? undefined : DESCRIPTION_LINES}>
        {words}
      </Text>
    </Pressable>
  );
}

function SetPage({ set, linkedAtS }: { set: DjSet; linkedAtS: number | null }) {
  const palette = usePalette();
  const { peaks, messages, waveformError, chatError } = useSetTrace(set.id);
  const { data: visits } = useSetPeople(set.id);
  const blocked = useBlocks();
  const ownName = useSession((state) => state.me.name);
  const { current, playing, loading, positionS: playedS, savedS, toggle, seek } = useSetPlayer(set);
  const sleeping = usePlayer((state) => state.sleepAtMs !== null);
  const sharedAtS = linkedAtS === null ? null : Math.min(linkedAtS, set.duration_s);
  const positionS = playedS ?? sharedAtS ?? savedS ?? 0;
  const title = djSetTitle(set);
  const chat = withoutBlocked(messages ?? [], blocked);
  const said = chat.filter((message) => message.offset_s <= positionS);
  const imageId = set.image_id;

  const share = () => Share.share({ message: momentUrl(DEN_SITE_URL, djSetPagePath(set.id), positionS), title });
  const emptyChat = () => {
    if (messages === null) return chatError ? <Notice text={errorText(chatError)} bad /> : <Loading what="the chat" />;
    if (chat.length === 0) return <Text tone="muted">nobody chatted during this one.</Text>;
    return <Text tone="muted">{`the chat replays along with the set. the first message comes in at ${formatDuration(chat[0].offset_s)}.`}</Text>;
  };

  return (
    <View style={[pageStyles.page, styles.page]}>
      <View style={styles.header}>
        <Pressable
          disabled={imageId == null}
          onPress={() => imageId != null && go(`/cover?${new URLSearchParams({ uri: djSetImageUrl(set.id, imageId, false, set.access_key), title })}`)}
          accessibilityRole="imagebutton"
          accessibilityLabel={`See the cover for ${title}`}
        >
          <Cover uri={djSetThumbUrl(set)} size={COVER_PX} />
        </Pressable>
        <View style={styles.words}>
          <Text variant="heading" numberOfLines={3}>
            {title}
          </Text>
          <DjNames credits={set} variant="small" />
          <Text variant="small" tone="muted">
            {`${formatDate(set.started_at)} · ${formatDuration(set.duration_s)}${set.is_private ? " · private" : ""}`}
          </Text>
        </View>
      </View>
      <View style={styles.controls}>
        <SkipButton direction="back" disabled={!current} />
        <Button
          label={playing ? "Pause" : "Play"}
          icon={playing ? "pause" : "play"}
          tone="red"
          filled={!playing}
          busy={loading}
          onPress={() => toggle(sharedAtS ?? undefined)}
          style={styles.play}
        />
        <SkipButton direction="forward" disabled={!current} />
      </View>
      <PlayerProblem trackId={djSetTrackId(set.id)} />
      <View style={styles.links}>
        {current ? (
          <TextButton label={sleeping ? "sleep timer on" : "sleep timer"} tone="muted" onPress={() => go("/player")} />
        ) : (
          <StartNote sharedAtS={sharedAtS} savedAtS={savedS} onStartOver={() => seek(0)} />
        )}
        <TextButton label={positionS < 1 ? "share" : `share at ${formatMoment(positionS)}`} onPress={share} style={styles.share} />
      </View>
      <About set={set} />
      <View style={[styles.stage, { borderColor: palette.line, backgroundColor: palette.raised }]}>
        <Waveform
          title={title}
          peaks={peaks}
          durationS={set.duration_s}
          positionS={positionS}
          ticks={chat.map((message) => message.offset_s)}
          onSeek={seek}
        />
        {/* the room as it was at this point: who was in, and what they'd just said */}
        <View style={styles.floor} pointerEvents="box-none">
          <People people={peopleAt(withoutBlocked(visits ?? [], blocked), positionS)} bubbles={replayBubbles(chat, positionS)} ownName={ownName} dance={playing} room={null} />
        </View>
      </View>
      {waveformError && <Notice text={errorText(waveformError)} bad />}
      <ChatList
        messages={said}
        ownName={ownName}
        room={null}
        timeOf={(message) => formatDuration(message.offset_s)}
        onPressMessage={(message) => seek(message.offset_s)}
        empty={emptyChat()}
      />
    </View>
  );
}

/** one past set: its waveform with the room standing under it, and its chat replaying along. */
export function SetScreen({ setId, linkedAtS }: { setId: number | null; linkedAtS: number | null }) {
  const { data: set, error, refetch } = useSet(setId);
  return (
    <PaletteContext value={AMBER}>
      {set ? (
        <SetPage set={set} linkedAtS={linkedAtS} />
      ) : (
        <View style={[pageStyles.page, styles.page]}>
          {setId === null ? <Problem message="that link doesn't point at a set." /> : error ? <Problem message={errorText(error)} onRetry={refetch} /> : <Loading what="the set" />}
        </View>
      )}
    </PaletteContext>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, gap: GAP.sm + 2, paddingTop: GAP.md },
  header: { flexDirection: "row", gap: 14 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  controls: { flexDirection: "row", alignItems: "center", gap: GAP.sm },
  play: { flex: 1 },
  links: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: GAP.md },
  share: { marginLeft: "auto" },
  startNote: { flexDirection: "row", alignItems: "center", gap: GAP.sm },
  stage: { borderWidth: 1, paddingHorizontal: 10, paddingTop: 10 },
  floor: { height: STAGE_HEIGHT_PX },
});
