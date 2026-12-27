import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, View } from "react-native";
import { usePalette } from "~/theme/theme";
import { Dancer } from "~/ui/dancers/Dancer";
import { DANCERS } from "~/ui/dancers/dancers";
import { Text } from "~/ui/Text";

const DANCER_HEIGHT_PX = 64;

/** the twelve dancers. the picked one dances. */
export function DancerPicker({ picked, onPick }: { picked: number | null; onPick: (avatar: number) => void }) {
  const palette = usePalette();
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel="Your dancer">
      {DANCERS.map((dancer, avatar) => {
        const isPicked = avatar === picked;
        const pick = () => {
          Haptics.selectionAsync();
          onPick(avatar);
        };
        return (
          <Pressable
            key={dancer.name}
            onPress={pick}
            accessibilityRole="radio"
            accessibilityLabel={dancer.name}
            accessibilityState={{ checked: isPicked }}
            style={[styles.choice, { borderColor: isPicked ? palette.ink : palette.line, backgroundColor: isPicked ? palette.raised : "transparent" }]}
          >
            <Dancer avatar={avatar} height={DANCER_HEIGHT_PX} dance={isPicked} />
            <Text variant="small" tone={isPicked ? "ink" : "muted"} maxFontSizeMultiplier={1.3}>
              {dancer.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { flexGrow: 1, flexBasis: "22%", alignItems: "center", gap: 4, paddingVertical: 10, borderWidth: 2 },
});
