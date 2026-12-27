import * as Haptics from "expo-haptics";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { DJ_CHAT_MESSAGE_MAX_LENGTH } from "@/app/opium-den/djApi";
import { askForProfile } from "~/features/account/askForProfile";
import { go } from "~/lib/go";
import { useAction } from "~/lib/useAction";
import { useLoggedIn, useSession } from "~/session/session";
import { FONT, GAP, TOUCH_TARGET, usePalette } from "~/theme/theme";
import { IconButton, TextButton } from "~/ui/Button";
import { Notice } from "~/ui/blocks";
import { Text } from "~/ui/Text";
import { CHAT_NEEDS_PROFILE } from "./chatPolicy";
import { sayInRoom } from "./presence";

/** where you talk. anyone can type, and it's sending that asks for a profile, keeping what they'd typed. */
export function Composer({ room }: { room: string }) {
  const palette = usePalette();
  const name = useSession((state) => state.me.name);
  const loggedIn = useLoggedIn();
  const [draft, setDraft] = useState("");
  const { busy, run, notice } = useAction();
  const content = draft.trim();

  const send = async () => {
    if (!content || busy) return;
    if (CHAT_NEEDS_PROFILE && !(await askForProfile("chat"))) return;
    const sent = await run(() => sayInRoom(room, content));
    if (!sent) return;
    setDraft("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <View style={styles.composer}>
      <View style={styles.row}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={send}
          submitBehavior="submit"
          returnKeyType="send"
          placeholder="say something"
          placeholderTextColor={palette.faint}
          selectionColor={palette.accent}
          keyboardAppearance="dark"
          maxLength={DJ_CHAT_MESSAGE_MAX_LENGTH}
          maxFontSizeMultiplier={1.6}
          accessibilityLabel="Chat message"
          style={[styles.input, { color: palette.ink, borderColor: palette.muted }]}
        />
        <IconButton icon="send" label="Send" onPress={send} disabled={!content || busy} color={palette.accent} />
      </View>
      {notice.text ? (
        <Notice {...notice} />
      ) : (
        <View style={styles.row}>
          <Text variant="small" tone="muted">
            {loggedIn || !CHAT_NEEDS_PROFILE ? `chatting as ${name}` : "chatting takes a profile, listening doesn't"}
          </Text>
          {loggedIn && <TextButton label="change" tone="muted" onPress={() => go("/profile")} style={styles.change} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  composer: { gap: 2, paddingBottom: GAP.sm },
  row: { flexDirection: "row", alignItems: "center", gap: GAP.sm },
  input: { flex: 1, minHeight: TOUCH_TARGET, borderWidth: 2, paddingHorizontal: 12, paddingVertical: 6, fontFamily: FONT.mono, fontSize: 21 },
  change: { minHeight: 32 },
});
