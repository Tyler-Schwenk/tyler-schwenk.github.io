import { useIsFocused } from "expo-router";
import { memo, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { PETALS, petalPath, POPPY_VIEW_BOX, STEM_PATH, veins, WIRE_COUNT, wirePath } from "@/components/opium-den/poppyShape";
import { GREEN, POPPY_GLOW, POPPY_LINE } from "~/theme/theme";

const RESTING_LEVEL = 7;
// a made up level meter, swinging back and forth over this while something plays
const SWING = [8, 15, 11, 19, 13, 17, 10, 16];
const SWING_STEP_MS = 290;
const UNLIT_OPACITY = 0.28;
const ASPECT_RATIO = 880 / 470;
const WIRE_COLOR = "rgba(90, 235, 180, 0.7)";
// the drawing's units are about a third of a pixel on a phone, so its lines are drawn thicker than the site's
const PETAL_WIDTH = 6;
const VEIN_WIDTH = 4;
const STEM_WIDTH = 10;
const WIRE_WIDTH = 2.5;
const GLOW_EXTRA_WIDTH = 14;
const GLOW_OPACITY = 0.16;

const PETAL_ART = PETALS.map((petal) => ({ outline: petalPath(petal), veins: veins(petal) }));
const WIRES = Array.from({ length: WIRE_COUNT }, (_, i) => wirePath(i, -1) + wirePath(i, 1)).join("");

const AnimatedPath = Animated.createAnimatedComponent(Path);

function Vein({ path, litAt, level }: { path: string; litAt: number; level: SharedValue<number> }) {
  const animatedProps = useAnimatedProps(() => ({ opacity: Math.min(1, Math.max(UNLIT_OPACITY, level.get() - litAt)) }));
  return <AnimatedPath d={path} fill="none" stroke={POPPY_LINE} strokeWidth={VEIN_WIDTH} strokeLinecap="round" animatedProps={animatedProps} />;
}

const Drawing = memo(function Drawing({ level }: { level: SharedValue<number> }) {
  return (
    <Svg width="100%" height="100%" viewBox={POPPY_VIEW_BOX}>
      <Path d={WIRES} fill="none" stroke={WIRE_COLOR} strokeWidth={WIRE_WIDTH} />
      <Path d={STEM_PATH} fill="none" stroke={POPPY_GLOW} strokeWidth={STEM_WIDTH + GLOW_EXTRA_WIDTH} opacity={GLOW_OPACITY} strokeLinecap="round" />
      <Path d={STEM_PATH} fill="none" stroke={POPPY_LINE} strokeWidth={STEM_WIDTH} strokeLinecap="round" />
      {PETAL_ART.map((petal) => [
        <Path key={`${petal.outline}glow`} d={petal.outline} fill="none" stroke={POPPY_GLOW} strokeWidth={PETAL_WIDTH + GLOW_EXTRA_WIDTH} opacity={GLOW_OPACITY} />,
        <Path key={petal.outline} d={petal.outline} fill={GREEN.bg} stroke={POPPY_LINE} strokeWidth={PETAL_WIDTH} strokeLinejoin="round" />,
        ...petal.veins.map((vein) => <Vein key={vein.path} {...vein} level={level} />),
      ])}
    </Svg>
  );
});

/**
 * the logo: a poppy whose veins light up from the middle like a level meter. for show, like
 * the site's: it swings while something plays, it isn't measuring the sound.
 */
export function Poppy({ playing }: { playing: boolean }) {
  const swing = useSharedValue(RESTING_LEVEL);
  const reducedMotion = useReducedMotion();
  const swinging = useIsFocused() && playing && !reducedMotion;
  // whole steps, like a meter's segments, so the drawing only redraws a few times a second
  const level = useDerivedValue(() => Math.round(swing.get()));

  useEffect(() => {
    if (!swinging) {
      swing.set(withTiming(RESTING_LEVEL));
      return;
    }
    const steps = SWING.map((to) => withTiming(to, { duration: SWING_STEP_MS, easing: Easing.inOut(Easing.quad) }));
    swing.set(withRepeat(withSequence(...steps), -1, true));
  }, [swinging, swing]);

  return (
    <View style={styles.poppy} accessible={false} importantForAccessibility="no-hide-descendants">
      <Drawing level={level} />
    </View>
  );
}

const styles = StyleSheet.create({
  poppy: { width: "100%", maxWidth: 520, alignSelf: "center", aspectRatio: ASPECT_RATIO },
});
