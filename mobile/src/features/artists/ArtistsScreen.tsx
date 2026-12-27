import { Pressable, StyleSheet, View } from "react-native";
import { djGuestPhotoUrl, djProfilePath, isDjOn, type DjGuest } from "@/app/opium-den/djApi";
import { errorText } from "~/api/client";
import { useArtists, useDjStatus } from "~/api/queries";
import { go } from "~/lib/go";
import { useSession } from "~/session/session";
import { usePalette } from "~/theme/theme";
import { Loading, Problem, Row } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";

const PHOTO_PX = 68;

function ArtistRow({ dj, live }: { dj: DjGuest; live: boolean }) {
  const palette = usePalette();
  return (
    <Pressable
      onPress={() => go(djProfilePath(dj.handle))}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { borderColor: palette.line, backgroundColor: pressed ? palette.raised : "transparent" }]}
    >
      <Cover uri={dj.photo_id === null ? null : djGuestPhotoUrl(dj.id, dj.photo_id, true)} size={PHOTO_PX} />
      <View style={styles.words}>
        <Text variant="heading" numberOfLines={2}>
          {dj.name}
        </Text>
        {live && (
          <Text variant="label" tone="accent">
            Live now
          </Text>
        )}
        {dj.bio && (
          <Text variant="small" tone="muted" numberOfLines={2}>
            {dj.bio}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** everyone who plays here. */
export function ArtistsScreen() {
  const { data: artists, error, refetch } = useArtists();
  const { data: status } = useDjStatus();
  const isDj = useSession((state) => state.member?.dj != null);
  const isLive = (dj: DjGuest) => status?.streams.some((stream) => isDjOn(stream, dj.id)) ?? false;
  return (
    <Screen onRefresh={refetch}>
      {artists === undefined && (error ? <Problem message={errorText(error)} onRetry={refetch} /> : <Loading what="the artists" />)}
      <View>
        {artists?.map((dj) => (
          <ArtistRow key={dj.id} dj={dj} live={isLive(dj)} />
        ))}
        {!isDj && <Row title="DJ here" detail="play your own sets live, from your own decks" onPress={() => go("/booth")} />}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, borderBottomWidth: 1, paddingVertical: 14 },
  words: { flex: 1, minWidth: 0, gap: 3 },
});
