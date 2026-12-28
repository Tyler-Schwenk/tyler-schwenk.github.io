import { useIsFocused } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { usePalette } from "~/theme/theme";

const BARS = [
  { from: 0.3, to: 1, ms: 420 },
  { from: 0.9, to: 0.35, ms: 520 },
  { from: 0.45, to: 0.8, ms: 340 },
];

function EqBar({ from, to, ms, moving }: { from: number; to: number; ms: number; moving: boolean }) {
  const { accent } = usePalette();
  const level = useSharedValue(from);
  useEffect(() => {
    level.set(moving ? withRepeat(withTiming(to, { duration: ms }), -1, true) : withTiming(from));
  }, [moving, from, to, ms, level]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: level.get() }] }));
  return <Animated.View style={[styles.bar, { backgroundColor: accent }, style]} />;
}

/** little bouncing bars on whatever's playing. */
export function EqBars({ moving }: { moving: boolean }) {
  const reducedMotion = useReducedMotion();
  const focused = useIsFocused();
  return (
    <View style={styles.bars} accessible={false}>
      {BARS.map((bar) => (
        <EqBar key={bar.ms} {...bar} moving={moving && focused && !reducedMotion} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: "row", gap: 2, height: 14, alignItems: "flex-end" },
  bar: { width: 4, height: 14, transformOrigin: "bottom" },
});
