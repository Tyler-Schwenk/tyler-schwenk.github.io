import { useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { signUpForDjAlerts } from "@/app/opium-den/djApi";
import { useArtists } from "~/api/queries";
import { emailProblem } from "~/features/account/validation";
import { useAction } from "~/lib/useAction";
import { useSession } from "~/session/session";
import { TOUCH_TARGET, usePalette } from "~/theme/theme";
import { Button } from "~/ui/Button";
import { Notice, Section } from "~/ui/blocks";
import { Field } from "~/ui/Field";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { hearAbout, setFollowing, stopPush, usePush } from "./push";

function Toggle({ label, detail, value, disabled, onChange }: { label: string; detail?: string; value: boolean; disabled: boolean; onChange: (value: boolean) => void }) {
  const palette = usePalette();
  return (
    <View style={[styles.toggle, { borderColor: palette.line }]}>
      <View style={styles.words}>
        <Text>{label}</Text>
        {detail && (
          <Text variant="small" tone="muted">
            {detail}
          </Text>
        )}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={label}
        trackColor={{ true: palette.muted, false: palette.line }}
        thumbColor={palette.ink}
        ios_backgroundColor={palette.raised}
      />
    </View>
  );
}

function EmailAlerts() {
  const [email, setEmail] = useState("");
  const { busy, run, notice, say } = useAction();
  const signUp = async () => {
    const problem = emailProblem(email);
    if (problem) {
      say(problem, true);
      return;
    }
    if (await run(() => signUpForDjAlerts(email.trim(), null), "You're on the list. Every email has a link to stop them.")) setEmail("");
  };
  return (
    <Section name="Email instead">
      <Text tone="muted">The same alerts by email, for every DJ. Separate from your profile, if you have one.</Text>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" onSubmitEditing={signUp} />
      <Notice {...notice} />
      <Button label="Email me" busy={busy} disabled={!email.trim()} onPress={signUp} />
    </Section>
  );
}

/** who this phone hears about when they go live. */
export function NotificationsScreen() {
  const isOn = usePush((state) => state.token !== null);
  const allDjs = usePush((state) => state.allDjs);
  const djIds = usePush((state) => state.djIds);
  const hasDjAccount = useSession((state) => state.member?.dj != null);
  const { data: artists } = useArtists();
  const { busy, run, notice } = useAction();

  return (
    <Screen>
      <Text tone="muted">A DJ sends one when they want people in the room. Nothing else gets sent{hasDjAccount ? ", except news about your own DJ account" : ""}.</Text>
      <View>
        <Toggle label="Notifications on this phone" value={isOn} disabled={busy} onChange={(on) => run(() => (on ? hearAbout({ allDjs: true, djIds }) : stopPush()))} />
        {isOn && <Toggle label="Every DJ" detail="new ones too" value={allDjs} disabled={busy} onChange={(on) => run(() => hearAbout({ allDjs: on, djIds }))} />}
      </View>
      <Notice {...notice} />
      {isOn && !allDjs && artists && (
        <Section name="Only these">
          <View>
            {artists.map((dj) => (
              <Toggle key={dj.id} label={dj.name} value={djIds.includes(dj.id)} disabled={busy} onChange={(on) => run(() => setFollowing(dj.id, on))} />
            ))}
          </View>
        </Section>
      )}
      <EmailAlerts />
    </Screen>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: TOUCH_TARGET + 8, borderBottomWidth: 1, paddingVertical: 8 },
  words: { flex: 1, minWidth: 0 },
});
