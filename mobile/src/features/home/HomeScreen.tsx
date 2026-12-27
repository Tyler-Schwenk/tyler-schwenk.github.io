import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorText } from "~/api/client";
import { useDjStatus, useSets } from "~/api/queries";
import { PushOffer } from "~/features/notifications/PushOffer";
import { SetRow } from "~/features/sets/SetRow";
import { go } from "~/lib/go";
import { usePlayer } from "~/player/player";
import { AMBER, GAP, PaletteContext } from "~/theme/theme";
import { TextButton } from "~/ui/Button";
import { Loading, Problem, Section } from "~/ui/blocks";
import { Poppy } from "~/ui/Poppy";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { LiveCard } from "./LiveCard";
import { ReplayCard } from "./ReplayCard";

const LATEST_COUNT = 3;

function Latest() {
  const { data: sets } = useSets();
  if (!sets || sets.length === 0) return null;
  const latest = sets.slice(0, LATEST_COUNT);
  const longestS = Math.max(...latest.map((set) => set.duration_s));
  return (
    <PaletteContext value={AMBER}>
      <Section name="Latest sets" action={<TextButton label="all of them" onPress={() => go("/archive")} />}>
        <View>
          {latest.map((set) => (
            <SetRow key={set.id} set={set} longestS={longestS} />
          ))}
        </View>
      </Section>
    </PaletteContext>
  );
}

/** the front page: whoever's on air, or the replay when nobody is. */
export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const status = useDjStatus();
  const sets = useSets();
  const playing = usePlayer((state) => state.playing);
  const streams = status.data?.streams ?? [];
  const refresh = () => Promise.all([status.refetch(), sets.refetch()]);

  return (
    <Screen onRefresh={refresh} style={{ paddingTop: insets.top + GAP.sm }}>
      <View>
        <Poppy playing={playing} />
        <Text variant="title" style={styles.name}>
          Live from{"\n"}the den
        </Text>
      </View>
      {status.data === undefined && (status.error ? <Problem message={errorText(status.error)} onRetry={refresh} /> : <Loading what="who's on" />)}
      {streams.map((stream) => (
        <LiveCard key={stream.room} stream={stream} />
      ))}
      {status.data && streams.length === 0 && <ReplayCard sets={sets.data ?? []} />}
      <PushOffer />
      <Latest />
    </Screen>
  );
}

const styles = StyleSheet.create({ name: { textAlign: "center" } });
