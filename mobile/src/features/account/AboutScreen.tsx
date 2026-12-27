import Constants from "expo-constants";
import { Linking, StyleSheet, View } from "react-native";
import { CONTACT_EMAIL, type PolicySection } from "@/components/opium-den/denPolicies";
import { DEN_SITE_URL } from "@/lib/siteMetadata";
import { go } from "~/lib/go";
import { Row } from "~/ui/blocks";
import { Poppy } from "~/ui/Poppy";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";

const WORDS = [
  "Just another local internet radio station.",
  "This was born out of the opium den in San Diego as a place for friends to play music for each other. The hope is that being live, and going long, makes for more creative and intentional music.",
  "It'll never be for profit, and there are no ads or any of that. Reach out if you want to collaborate in any way.",
];

export function AboutScreen() {
  return (
    <Screen>
      <Poppy playing={false} />
      {WORDS.map((words) => (
        <Text key={words}>{words}</Text>
      ))}
      <View>
        <Row title="Say hi" detail={CONTACT_EMAIL} onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)} />
        <Row title="On the web" detail={DEN_SITE_URL.replace("https://", "")} onPress={() => Linking.openURL(DEN_SITE_URL)} />
        <Row title="House rules" onPress={() => go("/rules")} />
        <Row title="Privacy" onPress={() => go("/privacy")} />
      </View>
      <Text variant="small" tone="faint" style={styles.version}>
        version {Constants.expoConfig?.version}
      </Text>
    </Screen>
  );
}

/** the house rules or the privacy notes, the same words as the site's. */
export function PolicyScreen({ sections }: { sections: PolicySection[] }) {
  return (
    <Screen>
      {sections.map(({ heading, paragraphs }) => (
        <View key={heading} style={styles.section}>
          <Text variant="heading">{heading}</Text>
          {paragraphs.map((paragraph) => (
            <Text key={paragraph} tone="muted">
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { gap: 10 }, version: { textAlign: "center" } });
