import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { GAP, PAGE_MAX_WIDTH, usePalette } from "~/theme/theme";
import { PullToRefresh } from "./PullToRefresh";

// how far above the keyboard a focused box sits
const KEYBOARD_GAP_PX = 24;

/** a scrolling page: padded, kept to a readable width on tablets, and clear of the keyboard. */
export function Screen({
  children,
  onRefresh,
  style,
}: {
  children: ReactNode;
  /** pulling down does this. */
  onRefresh?: () => Promise<unknown>;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = usePalette();
  return (
    <KeyboardAwareScrollView
      style={{ backgroundColor: palette.bg }}
      contentContainerStyle={styles.scroll}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      bottomOffset={KEYBOARD_GAP_PX}
      refreshControl={onRefresh && <PullToRefresh load={onRefresh} />}
    >
      <View style={[styles.page, style]}>{children}</View>
    </KeyboardAwareScrollView>
  );
}

export const pageStyles = StyleSheet.create({
  /** the page's width and side padding, for lists that scroll themselves. */
  page: { width: "100%", maxWidth: PAGE_MAX_WIDTH, alignSelf: "center", paddingHorizontal: GAP.md },
});

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  page: { width: "100%", maxWidth: PAGE_MAX_WIDTH, alignSelf: "center", padding: GAP.md, paddingBottom: GAP.xl, gap: GAP.lg },
});
