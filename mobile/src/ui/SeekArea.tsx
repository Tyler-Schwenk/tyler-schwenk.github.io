import * as Haptics from "expo-haptics";
import { useState, type ReactNode } from "react";
import { View, type AccessibilityActionEvent, type StyleProp, type ViewStyle } from "react-native";
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from "react-native-gesture-handler";

// sideways this far is a drag along the bar, up or down this far is scrolling the page
const DRAG_AFTER_PX = 8;
const SCROLL_AFTER_PX = 14;
const ACCESSIBLE_STEP_S = 30;

/** 0 to 1 along something of this length. */
export function shareOf(seconds: number, totalS: number): number {
  return totalS > 0 ? Math.min(1, Math.max(0, seconds / totalS)) : 0;
}

/**
 * something to tap or drag along to seek, like a waveform. it's drawn by children, which get
 * where a drag's holding it (null when nobody is). screen readers get it as a slider.
 */
export function SeekArea({
  totalS,
  positionS,
  onSeek,
  label,
  describe,
  floorPx = 0,
  style,
  children,
}: {
  totalS: number;
  positionS: number;
  onSeek: (seconds: number) => void;
  label: string;
  /** a time in words, like "12:30 of 1:02:00". */
  describe: (seconds: number) => string;
  /** this much off the bottom isn't for seeking: there's something else to tap there. */
  floorPx?: number;
  style?: StyleProp<ViewStyle>;
  children: (dragS: number | null) => ReactNode;
}) {
  const [widthPx, setWidthPx] = useState(0);
  const [dragS, setDragS] = useState<number | null>(null);
  const secondsAt = (x: number) => shareOf(x, widthPx) * totalS;
  const seek = (seconds: number) => {
    Haptics.selectionAsync();
    onSeek(seconds);
  };

  const hitSlop = { bottom: -floorPx };
  const pan = usePanGesture({
    runOnJS: true,
    hitSlop,
    activeOffsetX: [-DRAG_AFTER_PX, DRAG_AFTER_PX],
    failOffsetY: [-SCROLL_AFTER_PX, SCROLL_AFTER_PX],
    onUpdate: (event) => setDragS(secondsAt(event.x)),
    onDeactivate: (event) => {
      if (!event.canceled) seek(secondsAt(event.x));
      setDragS(null);
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    hitSlop,
    onDeactivate: (event) => {
      if (!event.canceled) seek(secondsAt(event.x));
    },
  });

  const onAction = (event: AccessibilityActionEvent) => {
    const step = event.nativeEvent.actionName === "increment" ? ACCESSIBLE_STEP_S : -ACCESSIBLE_STEP_S;
    onSeek(Math.min(totalS, Math.max(0, positionS + step)));
  };

  return (
    <GestureDetector gesture={useExclusiveGestures(pan, tap)}>
      <View
        style={style}
        onLayout={(event) => setWidthPx(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: describe(positionS) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={onAction}
      >
        {children(dragS)}
      </View>
    </GestureDetector>
  );
}
