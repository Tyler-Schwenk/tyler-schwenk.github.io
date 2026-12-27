import { StyleSheet, View } from "react-native";
import { useAction } from "~/lib/useAction";
import { GAP } from "~/theme/theme";
import { Button, TextButton } from "~/ui/Button";
import { Card, Notice } from "~/ui/blocks";
import { Text } from "~/ui/Text";
import { hearAbout, hidePushOffer, usePush } from "./push";

/** offers notifications once, on the home page. the phone's own question only comes up if they say yes. */
export function PushOffer() {
  const isOn = usePush((state) => state.token !== null);
  const isHidden = usePush((state) => state.isOfferHidden);
  const { busy, run, notice } = useAction();
  if (isOn || isHidden) return null;
  return (
    <Card>
      <Text>Want to know when someone goes live? No account or email needed, and it&apos;s only when a DJ sends one out.</Text>
      <View style={styles.buttons}>
        <Button label="Notify me" icon="bell" busy={busy} onPress={() => run(() => hearAbout({ allDjs: true, djIds: [] }))} />
        <TextButton label="no thanks" tone="muted" onPress={hidePushOffer} />
      </View>
      <Notice {...notice} />
    </Card>
  );
}

const styles = StyleSheet.create({ buttons: { flexDirection: "row", alignItems: "center", gap: GAP.md, marginLeft: -6 } });
