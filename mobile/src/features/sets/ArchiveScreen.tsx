import { useState } from "react";
import { FlatList, ScrollView, StyleSheet, View } from "react-native";
import { isDjOn } from "@/app/opium-den/djApi";
import { errorText } from "~/api/client";
import { useSets } from "~/api/queries";
import { AMBER, GAP, PaletteContext } from "~/theme/theme";
import { Button } from "~/ui/Button";
import { Loading, Problem } from "~/ui/blocks";
import { PullToRefresh } from "~/ui/PullToRefresh";
import { pageStyles } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { djOptions, type DjOption } from "./djFilter";
import { SetRow } from "./SetRow";

function DjFilter({ options, total, picked, onPick }: { options: DjOption[]; total: number; picked: number | null; onPick: (djId: number | null) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filter} accessibilityRole="tablist" accessibilityLabel="Show sets by">
      <Button label={`All ${total}`} selected={picked === null} onPress={() => onPick(null)} />
      {options.map(({ dj, count }) => (
        <Button key={dj.id} label={`${dj.name} ${count}`} selected={picked === dj.id} onPress={() => onPick(dj.id)} />
      ))}
    </ScrollView>
  );
}

/** every recorded set, newest first, to narrow down to one dj's. */
export function ArchiveScreen() {
  const { data: sets, error, refetch } = useSets();
  const [picked, setPicked] = useState<number | null>(null);
  const options = djOptions(sets ?? []);
  // a dj whose last set's gone drops it back to everyone
  const djId = options.some((option) => option.dj.id === picked) ? picked : null;
  const shown = (sets ?? []).filter((set) => djId === null || isDjOn(set, djId));
  const longestS = Math.max(0, ...(sets ?? []).map((set) => set.duration_s));

  return (
    <PaletteContext value={AMBER}>
      <FlatList
        data={shown}
        keyExtractor={(set) => String(set.id)}
        renderItem={({ item }) => <SetRow set={item} longestS={longestS} />}
        style={{ backgroundColor: AMBER.bg }}
        contentContainerStyle={[pageStyles.page, styles.list]}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<PullToRefresh load={refetch} />}
        ListHeaderComponent={options.length > 1 ? <DjFilter options={options} total={sets?.length ?? 0} picked={djId} onPick={setPicked} /> : undefined}
        ListEmptyComponent={
          <View style={styles.empty}>
            {sets === undefined ? (
              error ? <Problem message={errorText(error)} onRetry={refetch} /> : <Loading what="the archive" />
            ) : (
              <Text tone="muted">no sets recorded yet. they show up here when a live session ends.</Text>
            )}
          </View>
        }
        // each row draws a waveform, so only a few off screen ones are kept ready
        windowSize={5}
        initialNumToRender={6}
      />
    </PaletteContext>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: GAP.xl },
  filter: { marginHorizontal: -GAP.md, paddingHorizontal: GAP.sm, paddingTop: GAP.sm },
  empty: { paddingVertical: GAP.md },
});
