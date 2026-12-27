import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Tabs } from "expo-router/js-tabs";
import { useDjStatus } from "~/api/queries";
import { MiniPlayer } from "~/player/MiniPlayer";
import { TOUCH_TARGET, usePalette } from "~/theme/theme";
import { Icon, type IconName } from "./icons";
import { Text } from "./Text";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const TABS: Record<string, { label: string; icon: IconName }> = {
  "(home)": { label: "Home", icon: "home" },
  "(live)": { label: "Live", icon: "live" },
  "(archive)": { label: "Archive", icon: "archive" },
  "(artists)": { label: "Artists", icon: "artists" },
  "(you)": { label: "You", icon: "you" },
};
// the bar can't grow with very large text without covering the page
const MAX_TEXT_SCALE = 1.3;

/** the five tabs, with what's playing sitting on top of them. */
export function TabBar({ state, emitter, navigateToTab, insets }: TabBarProps) {
  const palette = usePalette();
  const { data: status } = useDjStatus();
  const someoneIsOn = (status?.streams.length ?? 0) > 0;
  return (
    <View style={{ backgroundColor: palette.bg }}>
      <MiniPlayer />
      <View accessibilityRole="tablist" style={[styles.bar, { borderColor: palette.line, paddingBottom: insets.bottom }]}>
        {state.routes.map((route, index) => {
          const { label, icon } = TABS[route.name];
          const selected = state.index === index;
          const isLit = route.name === "(live)" && someoneIsOn;
          const color = selected ? palette.ink : palette.faint;
          const press = () => {
            const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (!selected && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              onPress={press}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityLabel={isLit ? `${label}, someone's on now` : label}
              accessibilityState={{ selected }}
            >
              <View>
                <Icon name={icon} color={color} />
                {isLit && <View style={[styles.dot, { backgroundColor: palette.accent }]} />}
              </View>
              <Text variant="small" maxFontSizeMultiplier={MAX_TEXT_SCALE} numberOfLines={1} style={{ color }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: 1 },
  tab: { flex: 1, minHeight: TOUCH_TARGET + 6, alignItems: "center", justifyContent: "center", gap: 1, paddingTop: 6 },
  dot: { position: "absolute", top: -1, right: -5, width: 8, height: 8, borderRadius: 4 },
});
