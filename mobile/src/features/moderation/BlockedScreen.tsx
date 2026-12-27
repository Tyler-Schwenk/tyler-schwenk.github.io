import { StyleSheet, View } from "react-native";
import { usePalette } from "~/theme/theme";
import { TextButton } from "~/ui/Button";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { unblock, useBlocks } from "./blocks";

export function BlockedScreen() {
  const palette = usePalette();
  const blocked = useBlocks();
  return (
    <Screen>
      <Text tone="muted">{blocked.length > 0 ? "You don't see these people or anything they say, on this phone. They don't know." : "Nobody's blocked."}</Text>
      <View>
        {blocked.map(({ authorId, name }) => (
          <View key={authorId} style={[styles.row, { borderColor: palette.line }]}>
            <Text style={styles.name}>{name}</Text>
            <TextButton label="unblock" accessibilityLabel={`Unblock ${name}`} onPress={() => unblock(authorId)} />
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, paddingVertical: 4 },
  name: { flex: 1 },
});
