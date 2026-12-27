import { Linking, StyleSheet, View } from "react-native";
import type { RichText as Rich, SettingsRow } from "@/components/opium-den/djSetupText";
import { usePalette } from "~/theme/theme";
import { Text } from "~/ui/Text";

/** a paragraph of the setup instructions. */
export function RichText({ text }: { text: Rich }) {
  return (
    <Text tone="muted">
      {text.map((run, i) => {
        if (typeof run === "string") return run;
        if ("bold" in run) return <Text key={i}>{run.bold}</Text>;
        return (
          <Text key={i} tone="accentSoft" accessibilityRole="link" onPress={() => Linking.openURL(run.url)} style={styles.link}>
            {run.link}
          </Text>
        );
      })}
    </Text>
  );
}

/** a block of butt's settings, and where in butt they are. */
export function SettingsTable({ where, rows }: { where: string; rows: SettingsRow[] }) {
  const palette = usePalette();
  return (
    <View>
      <Text variant="label">{where}</Text>
      {rows.map(({ label, value }) => (
        <View key={label} accessible style={[styles.row, { borderColor: palette.line }]}>
          <Text tone="muted" style={styles.cell}>
            {label}
          </Text>
          <Text style={styles.cell}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  link: { textDecorationLine: "underline" },
  row: { flexDirection: "row", gap: 12, borderBottomWidth: 1, paddingVertical: 8 },
  cell: { flex: 1 },
});
