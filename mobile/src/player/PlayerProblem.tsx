import { StyleSheet, View } from "react-native";
import { Notice } from "~/ui/blocks";
import { usePlayer } from "./player";

/** what's wrong with the track that's playing, if anything: it stopped, or it's trying to get the connection back. */
export function PlayerProblem({ trackId }: { trackId: string }) {
  const isPlaying = usePlayer((state) => state.track?.id === trackId);
  const error = usePlayer((state) => state.error);
  const reconnecting = usePlayer((state) => state.reconnecting);
  if (!isPlaying || (!error && !reconnecting)) return null;
  return (
    <View style={styles.problem}>
      <Notice text={error ?? "lost the connection, getting it back..."} bad={error !== null} />
    </View>
  );
}

const styles = StyleSheet.create({ problem: { paddingVertical: 2 } });
