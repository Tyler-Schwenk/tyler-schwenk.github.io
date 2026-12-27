import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";
import { DJ_GUEST_ME_PATH, type DjGuestMe } from "@/app/opium-den/djApi";
import { buttServerSettings } from "@/components/opium-den/djSetupText";
import { useAction } from "~/lib/useAction";
import { adoptDj, authedRequest } from "~/session/session";
import { usePalette } from "~/theme/theme";
import { Button, IconButton, TextButton } from "~/ui/Button";
import { Notice } from "~/ui/blocks";
import { Text } from "~/ui/Text";

const HIDDEN_PASSWORD = "•".repeat(12);
const COPIED_DURATION_MS = 1_500;

function SettingRow({ label, value, secret }: { label: string; value: string; secret: boolean }) {
  const palette = usePalette();
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(!secret);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_DURATION_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => setCopied(await Clipboard.setStringAsync(value));
  return (
    <View style={[styles.row, { borderColor: palette.line }]}>
      <View style={styles.words}>
        <Text variant="small" tone="muted">
          {label}
        </Text>
        <Text selectable={shown}>{shown ? value : HIDDEN_PASSWORD}</Text>
      </View>
      {secret && <TextButton label={shown ? "hide" : "show"} accessibilityLabel={`${shown ? "Hide" : "Show"} the ${label}`} tone="muted" onPress={() => setShown(!shown)} />}
      <IconButton icon={copied ? "check" : "copy"} label={copied ? `${label} copied` : `Copy ${label}`} size={18} onPress={copy} />
    </View>
  );
}

/** butt's server settings with the dj's own stream password, to copy or send over to the laptop. */
export function ButtSettings({ dj }: { dj: DjGuestMe }) {
  const { busy, run, notice } = useAction();
  const { stream_password: password } = dj;
  const makePassword = () =>
    run(
      async () => adoptDj(await authedRequest<DjGuestMe>(`${DJ_GUEST_ME_PATH}/stream-password`, "couldn't make a new stream password", { method: "POST" })),
      "New stream password made. Put it in butt's server settings."
    );
  if (password === null) {
    return (
      <>
        <Text tone="muted">You haven&apos;t got a stream password yet. Make one to see your settings.</Text>
        <Button label="Make a stream password" busy={busy} onPress={makePassword} />
        <Notice {...notice} />
      </>
    );
  }
  const settings = buttServerSettings(password, dj.mount);
  const confirmNew = () =>
    Alert.alert("Make a new stream password?", "butt stops connecting until you put the new one in.", [
      { text: "Make a new one", style: "destructive", onPress: makePassword },
      { text: "Cancel", style: "cancel" },
    ]);
  return (
    <View>
      {settings.map(({ label, value }) => (
        <SettingRow key={label} label={label} value={value} secret={value === password} />
      ))}
      <Button
        label="Send them to your laptop"
        icon="share"
        onPress={() => Share.share({ message: settings.map(({ label, value }) => `${label}: ${value}`).join("\n") })}
        style={styles.send}
      />
      <TextButton label="make a new stream password" tone="muted" disabled={busy} onPress={confirmNew} />
      <Notice {...notice} />
      <Text variant="small" tone="muted">
        The stream password is only for butt, not your login. Keep it to yourself: whoever has it can go live as you.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, paddingVertical: 4 },
  words: { flex: 1, minWidth: 0 },
  send: { marginTop: 12 },
});
