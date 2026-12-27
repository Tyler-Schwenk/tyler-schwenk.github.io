import { SplashScreen, type ErrorBoundaryProps } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GAP, GREEN } from "~/theme/theme";
import { Button } from "./Button";

/** the app broke while drawing. in the phone's own font, since the app's might be what broke. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return (
    <View style={styles.page}>
      <Text style={styles.words}>Something in the app broke. Try again, and if it keeps happening, close the app and open it again.</Text>
      <Text style={styles.detail}>{error.message}</Text>
      <Button label="Try again" onPress={retry} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: "center", gap: GAP.lg, padding: GAP.lg, backgroundColor: GREEN.bg },
  words: { color: GREEN.ink, fontSize: 18 },
  detail: { color: GREEN.muted },
});
