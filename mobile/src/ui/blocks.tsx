import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { GAP, TOUCH_TARGET, usePalette } from "~/theme/theme";
import { TextButton } from "./Button";
import { Icon, type IconName } from "./icons";
import { Text } from "./Text";

/** a section with its name set into a line that turns down at both ends. */
export function Section({ name, action, children, style }: { name: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { ink } = usePalette();
  return (
    <View style={[styles.section, style]}>
      <View style={styles.bracketRow}>
        <View style={[styles.bracket, styles.bracketLeft, { borderColor: ink }]} />
        <Text variant="heading" style={styles.sectionName}>
          {name.toUpperCase()}
        </Text>
        <View style={[styles.bracket, styles.bracketRight, { borderColor: ink }]} />
        {action}
      </View>
      {children}
    </View>
  );
}

/** a lit panel. urgent ones have the red edge. */
export function Card({ children, urgent = false, style }: { children: ReactNode; urgent?: boolean; style?: StyleProp<ViewStyle> }) {
  const palette = usePalette();
  return (
    <View style={[styles.card, { backgroundColor: palette.raised, borderColor: urgent ? palette.accent : palette.line }, style]}>{children}</View>
  );
}

export function Loading({ what }: { what: string }) {
  const palette = usePalette();
  return (
    <View style={styles.loading} accessible accessibilityLabel={`Loading ${what}`}>
      <ActivityIndicator color={palette.ink} />
      <Text variant="small" tone="muted">
        loading {what}...
      </Text>
    </View>
  );
}

/** something didn't load: why, and another go at it. */
export function Problem({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card urgent>
      <Text accessibilityRole="alert">{message}</Text>
      {onRetry && <TextButton label="try again" onPress={onRetry} />}
    </Card>
  );
}

/** how something just went, under the button that did it. */
export function Notice({ text, bad = false }: { text: string | null; bad?: boolean }) {
  if (!text) return null;
  return (
    <Text variant="small" tone={bad ? "accentSoft" : "ink"} accessibilityLiveRegion="polite" accessibilityRole={bad ? "alert" : undefined}>
      {text}
    </Text>
  );
}

/** a row that goes somewhere, or does something. */
export function Row({
  title,
  detail,
  icon,
  onPress,
  tone = "ink",
}: {
  title: string;
  detail?: string;
  icon?: IconName;
  onPress: () => void;
  tone?: "ink" | "accentSoft";
}) {
  const palette = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { borderColor: palette.line, backgroundColor: pressed ? palette.raised : "transparent" }]}
    >
      {icon && <Icon name={icon} color={palette[tone]} />}
      <View style={styles.rowText}>
        <Text tone={tone}>{title}</Text>
        {detail && (
          <Text variant="small" tone="muted">
            {detail}
          </Text>
        )}
      </View>
      <Icon name="forward" size={16} color={palette.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: GAP.md },
  bracketRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 30 },
  sectionName: { flexShrink: 1 },
  bracket: { height: 10, marginTop: 8, borderTopWidth: 2, opacity: 0.75 },
  bracketLeft: { width: 20, borderLeftWidth: 2 },
  bracketRight: { flex: 1, minWidth: 12, borderRightWidth: 2 },
  card: { borderWidth: 1, padding: GAP.md, gap: GAP.sm + 2 },
  loading: { flexDirection: "row", alignItems: "center", gap: GAP.sm + 2, paddingVertical: GAP.md },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: TOUCH_TARGET + 8, borderBottomWidth: 1, paddingVertical: 10 },
  rowText: { flex: 1, minWidth: 0 },
});
