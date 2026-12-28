import { useIsFocused } from "expo-router";
import { memo, useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, { cancelAnimation, Easing, makeMutable, useAnimatedStyle, useReducedMotion, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { G, Path } from "react-native-svg";
import { usePalette } from "~/theme/theme";
import { DANCER_HEIGHT, DANCER_WIDTH, dancerFor, type Dancer as DancerArt } from "./dancers";

// two beats of a 120 bpm track
const STEP_MS = 1000;
const BOB_PX = 2;
const LIMB_WIDTH = 3;
const LINE_WIDTH = 2.4;

// 0 to 1 over one two-beat step. everyone's on the same one, so the room moves together
const step = makeMutable(0);
let dancing = 0;

function useStep(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    dancing += 1;
    if (dancing === 1) step.set(withRepeat(withTiming(1, { duration: STEP_MS, easing: Easing.linear }), -1));
    return () => {
      dancing -= 1;
      if (dancing > 0) return;
      cancelAnimation(step);
      step.set(0);
    };
  }, [active]);
}

const Frame = memo(function Frame({ art, mirrored, height, ink, bg }: { art: DancerArt; mirrored: boolean; height: number; ink: string; bg: string }) {
  return (
    <Svg width={(height * DANCER_WIDTH) / DANCER_HEIGHT} height={height} viewBox={`0 0 ${DANCER_WIDTH} ${DANCER_HEIGHT}`}>
      <G transform={mirrored ? `translate(${DANCER_WIDTH} 0) scale(-1 1)` : undefined}>
        <Path d={art.limbs} fill="none" stroke={ink} strokeWidth={LIMB_WIDTH} strokeLinecap="round" strokeLinejoin="round" />
        {art.body.map((shape) =>
          shape.kind === "line" ? (
            <Path key={shape.d} d={shape.d} fill="none" stroke={ink} strokeWidth={LINE_WIDTH} strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <Path key={shape.d} d={shape.d} fill={shape.kind === "hole" ? bg : ink} />
          )
        )}
      </G>
    </Svg>
  );
});

/** one of the app's dancers, dancing or standing still. */
export function Dancer({ avatar, height, dance = false }: { avatar: number; height: number; dance?: boolean }) {
  const palette = usePalette();
  const isStill = useReducedMotion();
  const focused = useIsFocused();
  const moving = dance && focused && !isStill;
  useStep(moving);
  const art = dancerFor(avatar);
  const bob = useAnimatedStyle(() => ({
    transform: [{ translateY: moving ? -BOB_PX * Math.abs(Math.sin(step.get() * 2 * Math.PI)) : 0 }],
  }));
  const first = useAnimatedStyle(() => ({ opacity: !moving || step.get() < 0.5 ? 1 : 0 }));
  const second = useAnimatedStyle(() => ({ opacity: moving && step.get() >= 0.5 ? 1 : 0 }));
  const frame = { art, height, ink: palette.ink, bg: palette.bg };

  return (
    <Animated.View style={bob}>
      <Animated.View style={first}>
        <Frame {...frame} mirrored={false} />
      </Animated.View>
      {moving && (
        <Animated.View style={[StyleSheet.absoluteFill, second]}>
          <Frame {...frame} mirrored />
        </Animated.View>
      )}
    </Animated.View>
  );
}
