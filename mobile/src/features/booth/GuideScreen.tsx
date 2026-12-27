import { View } from "react-native";
import {
  ADD_SERVER,
  BUTT_AUDIO_SETTINGS,
  BUTT_STREAM_SETTINGS,
  buttServerSettings,
  GOOD_TO_KNOW,
  GUIDE_INTRO,
  INSTALL_TAILSCALE,
  PLAY_FIRST_SET,
  SAVE_BUTT,
  SETUP_FIXES,
  SOUND_INTO_BUTT,
} from "@/components/opium-den/djSetupText";
import { Section } from "~/ui/blocks";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { RichText, SettingsTable } from "./RichText";

/** how streaming here works, readable without a dj account. their own settings are in their setup. */
export function GuideScreen() {
  return (
    <Screen>
      <Text>{GUIDE_INTRO}</Text>
      <Section name="Good to know">
        {GOOD_TO_KNOW.map((note) => (
          <Text key={note} tone="muted">
            {note}
          </Text>
        ))}
      </Section>
      <Section name="1. The network">
        <RichText text={INSTALL_TAILSCALE} />
        <Text tone="muted">Then open the Tailscale invite in your booth&apos;s setup and accept it. It adds the den&apos;s server, fart-pi, and gives it access to nothing of yours.</Text>
      </Section>
      <Section name="2. Your sound">
        {SOUND_INTO_BUTT.map((text, i) => (
          <RichText key={i} text={text} />
        ))}
      </Section>
      <Section name="3. butt">
        <SettingsTable where="Main > Server > Add" rows={buttServerSettings("your stream password, from your booth", "your handle, no slash")} />
        <RichText text={ADD_SERVER} />
        <SettingsTable where="Audio" rows={BUTT_AUDIO_SETTINGS} />
        <SettingsTable where="Stream (tick both)" rows={BUTT_STREAM_SETTINGS} />
        {SAVE_BUTT.map((text, i) => (
          <RichText key={i} text={text} />
        ))}
      </Section>
      <Section name="4. Check it">
        <Text tone="muted">{PLAY_FIRST_SET}</Text>
      </Section>
      <Section name="If it doesn't work">
        {SETUP_FIXES.map(({ problem, fix }) => (
          <View key={problem}>
            <Text>{problem}</Text>
            <Text tone="muted">{fix}</Text>
          </View>
        ))}
      </Section>
    </Screen>
  );
}
