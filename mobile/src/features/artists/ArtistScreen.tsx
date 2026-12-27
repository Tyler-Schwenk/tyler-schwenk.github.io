import { Stack } from "expo-router";
import { Linking, Share, StyleSheet, View } from "react-native";
import { djGuestPhotoUrl, djProfilePath, isDjOn, liveRoomPath, type DjGuestProfile } from "@/app/opium-den/djApi";
import { DEN_SITE_URL } from "@/lib/siteMetadata";
import { errorText } from "~/api/client";
import { useArtist, useDjStatus } from "~/api/queries";
import { FollowButton } from "~/features/notifications/FollowButton";
import { SetRow } from "~/features/sets/SetRow";
import { go } from "~/lib/go";
import { AMBER, GAP, PaletteContext } from "~/theme/theme";
import { Button, TextButton } from "~/ui/Button";
import { Loading, Problem, Section } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { Screen } from "~/ui/Screen";
import { SegmentText } from "~/ui/SegmentText";
import { Text } from "~/ui/Text";

const PHOTO_PX = 128;
const S_PER_H = 3600;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={styles.stat}>
      <SegmentText text={value} height={30} />
      <Text variant="label" tone="muted">
        {label}
      </Text>
    </View>
  );
}

function ArtistPage({ dj }: { dj: DjGuestProfile }) {
  const { data: status } = useDjStatus();
  const stream = status?.streams.find((candidate) => isDjOn(candidate, dj.id));
  const hours = dj.sets.reduce((sum, set) => sum + set.duration_s, 0) / S_PER_H;
  const longestS = Math.max(0, ...dj.sets.map((set) => set.duration_s));
  return (
    <>
      <View style={styles.header}>
        <Cover uri={dj.photo_id === null ? null : djGuestPhotoUrl(dj.id, dj.photo_id)} size={PHOTO_PX} label={`Photo of ${dj.name}`} />
        <View style={styles.words}>
          <Text variant="heading">{dj.name}</Text>
          <View style={styles.stats}>
            <Stat label="sets" value={String(dj.sets.length)} />
            <Stat label="hours" value={hours.toFixed(1)} />
          </View>
        </View>
      </View>
      {stream && <Button label="Live now, come in" icon="live" tone="red" filled onPress={() => go(liveRoomPath(stream.room))} />}
      {dj.bio && <Text tone="muted">{dj.bio}</Text>}
      <View style={styles.links}>
        {dj.links.map((link) => (
          <TextButton key={link.url} label={link.label} onPress={() => Linking.openURL(link.url)} />
        ))}
        <TextButton label="share" tone="muted" onPress={() => Share.share({ message: `${DEN_SITE_URL}${djProfilePath(dj.handle)}` })} />
      </View>
      <FollowButton djId={dj.id} name={dj.name} />
      <PaletteContext value={AMBER}>
        <Section name="Sets">
          <View>
            {dj.sets.map((set) => (
              <SetRow key={set.id} set={set} longestS={longestS} showDj={false} />
            ))}
            {dj.sets.length === 0 && <Text tone="muted">nothing recorded yet.</Text>}
          </View>
        </Section>
      </PaletteContext>
    </>
  );
}

/** a dj's page: who they are, their links, hearing when they're live, and every set. */
export function ArtistScreen({ handle }: { handle: string }) {
  const { data: dj, error, refetch } = useArtist(handle);
  return (
    <Screen onRefresh={refetch}>
      <Stack.Screen options={{ title: dj?.name ?? "Artist" }} />
      {dj ? <ArtistPage dj={dj} /> : error ? <Problem message={errorText(error)} onRetry={refetch} /> : <Loading what="their page" />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", gap: GAP.md },
  words: { flex: 1, minWidth: 0, justifyContent: "space-between" },
  stats: { flexDirection: "row", gap: GAP.lg },
  stat: { gap: 6 },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP.lg },
});
