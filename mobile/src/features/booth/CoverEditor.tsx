import { StyleSheet, View } from "react-native";
import { pickPicture } from "~/api/pictures";
import { useAction } from "~/lib/useAction";
import { GAP } from "~/theme/theme";
import { Button, TextButton } from "~/ui/Button";
import { Notice } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { Text } from "~/ui/Text";

const PICTURE_PX = 96;

/** a picture with buttons to change it, saved as soon as one's picked. what is like "cover" or "photo". */
export function CoverEditor({ uri, what, hint, onChange }: { uri: string | null; what: string; hint: string; onChange: (form: FormData | null) => Promise<void> }) {
  const { busy, run, notice } = useAction();
  const pick = () =>
    run(async () => {
      const form = await pickPicture(true);
      if (form) await onChange(form);
    });
  return (
    <View style={styles.editor}>
      <View style={styles.row}>
        <Cover uri={uri} size={PICTURE_PX} label={uri === null ? `No ${what} yet` : `Your ${what}`} />
        <View style={styles.buttons}>
          <Button label={uri === null ? `Add a ${what}` : `Change ${what}`} icon="camera" busy={busy} onPress={pick} />
          {uri !== null && <TextButton label={`remove ${what}`} tone="muted" disabled={busy} onPress={() => run(() => onChange(null))} />}
        </View>
      </View>
      <Text variant="small" tone="muted">
        {hint}
      </Text>
      <Notice {...notice} />
    </View>
  );
}

const styles = StyleSheet.create({
  editor: { gap: GAP.sm },
  row: { flexDirection: "row", alignItems: "center", gap: GAP.sm },
  buttons: { flex: 1, alignItems: "flex-start" },
});
