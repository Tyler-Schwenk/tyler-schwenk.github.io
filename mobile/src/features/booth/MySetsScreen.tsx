import { Pressable, StyleSheet, View } from "react-native";
import { formatDate, formatDuration } from "@/app/admin/format";
import { djSetPagePath, djSetThumbUrl, djSetTitle, type DjGuestMe, type DjSet } from "@/app/opium-den/djApi";
import { errorText } from "~/api/client";
import { useMySets } from "~/api/queries";
import { go } from "~/lib/go";
import { AMBER, PaletteContext, usePalette } from "~/theme/theme";
import { Loading, Problem } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { Icon } from "~/ui/icons";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { WithDj } from "./WithDj";

const COVER_PX = 60;

function MySetRow({ set, isOwn }: { set: DjSet; isOwn: boolean }) {
  const palette = usePalette();
  const notes = [set.title ? formatDate(set.started_at) : "untitled", formatDuration(set.duration_s), set.is_private ? "private" : null, isOwn ? null : `${set.dj?.name}'s`];
  return (
    <Pressable
      onPress={() => go(isOwn ? `/booth/edit-set?id=${set.id}` : djSetPagePath(set.id))}
      accessibilityRole="button"
      accessibilityHint={isOwn ? "Edits it" : "Opens it"}
      style={({ pressed }) => [styles.row, { borderColor: palette.line, backgroundColor: pressed ? palette.raised : "transparent" }]}
    >
      <Cover uri={djSetThumbUrl(set)} size={COVER_PX} />
      <View style={styles.words}>
        <Text numberOfLines={2}>{djSetTitle(set)}</Text>
        <Text variant="small" tone="muted">
          {notes.filter(Boolean).join(" · ")}
        </Text>
      </View>
      <Icon name="forward" size={16} color={palette.faint} />
    </Pressable>
  );
}

function MySets({ dj }: { dj: DjGuestMe }) {
  const { data: sets, error, refetch } = useMySets(dj.id);
  return (
    <Screen onRefresh={refetch}>
      {sets === undefined && (error ? <Problem message={errorText(error)} onRetry={refetch} /> : <Loading what="your sets" />)}
      {sets?.length === 0 && <Text tone="muted">No sets yet. They show up here when a live stream over two minutes ends.</Text>}
      <View>
        {sets?.map((set) => (
          <MySetRow key={set.id} set={set} isOwn={set.dj?.id === dj.id} />
        ))}
      </View>
    </Screen>
  );
}

/** every set a dj's on, private ones too. their own open for editing. */
export function MySetsScreen() {
  return (
    <PaletteContext value={AMBER}>
      <WithDj>{(dj) => <MySets dj={dj} />}</WithDj>
    </PaletteContext>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, borderBottomWidth: 1, paddingVertical: 12 },
  words: { flex: 1, minWidth: 0, gap: 2 },
});
