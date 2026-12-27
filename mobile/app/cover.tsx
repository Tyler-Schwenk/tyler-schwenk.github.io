import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GREEN } from "~/theme/theme";
import { IconButton } from "~/ui/Button";

/** a set's cover, as big as the screen. */
export default function CoverRoute() {
  const { uri, title } = useLocalSearchParams<{ uri: string; title: string }>();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <IconButton icon="close" label="Close the cover" onPress={() => router.back()} />
      <Image source={uri} style={styles.image} contentFit="contain" accessibilityLabel={`Cover for ${title}`} />
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: GREEN.bg }, image: { flex: 1 } });
