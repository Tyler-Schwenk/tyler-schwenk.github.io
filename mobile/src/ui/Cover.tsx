import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { usePalette } from "~/theme/theme";
import { Icon } from "./icons";

const FADE_MS = 150;
const DIM_OPACITY = 0.45;

/** a set's cover or a dj's photo, or a record where there isn't one. decorative unless it gets a label. */
export function Cover({ uri, size, round = false, dim = false, label }: { uri: string | null; size: number; round?: boolean; dim?: boolean; label?: string }) {
  const palette = usePalette();
  const box = { width: size, height: size, borderRadius: round ? size / 2 : 0, opacity: dim ? DIM_OPACITY : 1 };
  if (uri === null) {
    return (
      <View style={[styles.empty, box, { borderColor: palette.line, backgroundColor: palette.raised }]} accessible={label !== undefined} accessibilityLabel={label}>
        <Icon name="artists" size={size * 0.5} color={palette.faint} />
      </View>
    );
  }
  return <Image source={uri} style={[box, { backgroundColor: palette.raised }]} contentFit="cover" transition={FADE_MS} accessible={label !== undefined} accessibilityLabel={label} />;
}

const styles = StyleSheet.create({
  empty: { alignItems: "center", justifyContent: "center", borderWidth: 1 },
});
