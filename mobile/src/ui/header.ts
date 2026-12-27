import type { NativeStackNavigationOptions } from "expo-router";
import { FONT, GREEN } from "~/theme/theme";

/** every stack's header, on the hi-fi's black. */
export const HEADER: NativeStackNavigationOptions = {
  headerStyle: { backgroundColor: GREEN.bg },
  headerTintColor: GREEN.ink,
  headerTitleStyle: { fontFamily: FONT.wide, fontSize: 14 },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: "minimal",
  contentStyle: { backgroundColor: GREEN.bg },
};
