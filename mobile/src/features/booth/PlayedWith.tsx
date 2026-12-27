import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { DjGuest } from "@/app/opium-den/djApi";
import { useArtists } from "~/api/queries";
import { useAction } from "~/lib/useAction";
import { Button, TextButton } from "~/ui/Button";
import { Notice } from "~/ui/blocks";
import { Text } from "~/ui/Text";
import { changeCoDj } from "./setEdits";

/** who else played a set, for a b2b off one pair of decks. saves as soon as one's picked. */
export function PlayedWith({ setId, ownerId, coDjs }: { setId: number; ownerId: number; coDjs: DjGuest[] }) {
  const [picking, setPicking] = useState(false);
  const { data: artists } = useArtists();
  const { busy, run, notice } = useAction();
  const onIt = new Set([ownerId, ...coDjs.map((dj) => dj.id)]);
  const choices = (artists ?? []).filter((dj) => !onIt.has(dj.id));
  const add = async (dj: DjGuest) => {
    if (await run(() => changeCoDj(setId, dj, true))) setPicking(false);
  };
  return (
    <View>
      {coDjs.map((dj) => (
        <View key={dj.id} style={styles.dj}>
          <Text style={styles.name}>with {dj.name}</Text>
          <TextButton label="take off" accessibilityLabel={`Take ${dj.name} off this set`} tone="muted" disabled={busy} onPress={() => run(() => changeCoDj(setId, dj, false))} />
        </View>
      ))}
      {picking &&
        choices.map((dj) => <Button key={dj.id} label={dj.name} icon="plus" accessibilityLabel={`Add ${dj.name}`} disabled={busy} onPress={() => add(dj)} />)}
      {choices.length > 0 && <TextButton label={picking ? "never mind" : "played with someone? add them"} disabled={busy} onPress={() => setPicking(!picking)} />}
      <Notice {...notice} />
    </View>
  );
}

const styles = StyleSheet.create({
  dj: { flexDirection: "row", alignItems: "center" },
  name: { flex: 1 },
});
