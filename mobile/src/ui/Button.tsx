import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { GAP, TOUCH_TARGET, usePalette } from "~/theme/theme";
import { Icon, type IconName } from "./icons";
import { Text } from "./Text";

const SLANT = "-20deg";
const PRESSED_OPACITY = 0.6;
const DISABLED_OPACITY = 0.35;

type Tone = "plain" | "red";

type ButtonProps = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  tone?: Tone;
  /** filled in: it's the one picked, or the main thing to press. */
  filled?: boolean;
  /** says it's one of a set, and whether it's picked. */
  selected?: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** what a screen reader says, when the label isn't enough on its own. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** the display's slanted outline button. */
export function Button({ label, onPress, icon, tone = "plain", filled, selected, busy, disabled, accessibilityLabel, style }: ButtonProps) {
  const palette = usePalette();
  const lit = tone === "red" ? palette.accent : palette.ink;
  // a dimmed fill would swallow its own label
  const isFilled = (filled && !disabled) || selected;
  const color = isFilled ? palette.bg : lit;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || busy, busy, selected }}
      style={({ pressed }) => [styles.button, { opacity: disabled ? DISABLED_OPACITY : pressed ? PRESSED_OPACITY : 1 }, style]}
    >
      <View style={[styles.outline, { borderColor: lit, backgroundColor: isFilled ? lit : "transparent" }]} />
      {busy ? <ActivityIndicator size="small" color={color} /> : icon && <Icon name={icon} size={15} color={color} />}
      <Text variant="label" style={[styles.label, { color }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** plain underlined words to press, for the quieter choices. */
export function TextButton({
  label,
  onPress,
  tone = "ink",
  disabled,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress: () => void;
  tone?: "ink" | "muted" | "accentSoft";
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.textButton, { opacity: disabled ? DISABLED_OPACITY : pressed ? PRESSED_OPACITY : 1 }, style]}
    >
      <Text variant="small" tone={tone} style={styles.underlined}>
        {label}
      </Text>
    </Pressable>
  );
}

/** a square button with only an icon. */
export function IconButton({
  icon,
  label,
  onPress,
  size = 22,
  color,
  disabled,
  children,
}: {
  icon?: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  color?: string;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? DISABLED_OPACITY : pressed ? PRESSED_OPACITY : 1 }]}
    >
      {icon && <Icon name={icon} size={size} color={color} />}
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 22,
    paddingVertical: GAP.sm,
  },
  outline: { position: "absolute", top: 4, bottom: 4, left: 7, right: 7, borderWidth: 2, transform: [{ skewX: SLANT }] },
  label: { textAlign: "center", flexShrink: 1 },
  textButton: { minHeight: TOUCH_TARGET, justifyContent: "center" },
  underlined: { textDecorationLine: "underline" },
  iconButton: { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, alignItems: "center", justifyContent: "center" },
});
