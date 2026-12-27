import { Michroma_400Regular } from "@expo-google-fonts/michroma";
import { VT323_400Regular } from "@expo-google-fonts/vt323";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { DarkTheme, SplashScreen, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { queryClient } from "~/api/queries";
import { loadBlocks } from "~/features/moderation/blocks";
import { loadPush } from "~/features/notifications/push";
import { PushKeeper } from "~/features/notifications/PushKeeper";
import { RoomKeeper } from "~/features/room/RoomKeeper";
import { useLifecycle } from "~/lib/lifecycle";
import { startSession, useSession } from "~/session/session";
import { GREEN } from "~/theme/theme";
import { HEADER } from "~/ui/header";

export { ErrorBoundary } from "~/ui/ErrorBoundary";
// a link straight to a page still has the tabs behind it
export const unstable_settings = { anchor: "(tabs)" };

const THEME = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: GREEN.bg, card: GREEN.bg, text: GREEN.ink, primary: GREEN.ink, border: GREEN.line, notification: GREEN.accent },
};

SplashScreen.preventAutoHideAsync();
// before anything draws, so a blocked person never flashes up
const phoneRead = Promise.all([loadBlocks(), loadPush()]);

function App() {
  useLifecycle();
  return (
    <>
      <StatusBar style="light" />
      <RoomKeeper />
      <PushKeeper />
      <Stack screenOptions={HEADER}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="player" options={{ headerShown: false, presentation: "fullScreenModal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="cover" options={{ headerShown: false, presentation: "fullScreenModal", animation: "fade" }} />
        <Stack.Screen name="join" options={{ title: "Create profile", presentation: "modal" }} />
        <Stack.Screen name="report" options={{ title: "Report", presentation: "modal" }} />
        {/* over the sheets above too, which link to them */}
        <Stack.Screen name="rules" options={{ title: "House rules", presentation: "modal" }} />
        <Stack.Screen name="privacy" options={{ title: "Privacy", presentation: "modal" }} />
        <Stack.Screen name="reset" options={{ title: "New password" }} />
        <Stack.Screen name="+not-found" options={{ title: "Not here" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Michroma_400Regular, VT323_400Regular });
  const sessionReady = useSession((state) => state.ready);
  // the phone's own font is better than no app
  const ready = sessionReady && (fontsLoaded || fontError !== null);
  useEffect(() => {
    phoneRead.then(startSession);
  }, []);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider value={THEME}>
            <App />
          </ThemeProvider>
        </QueryClientProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
