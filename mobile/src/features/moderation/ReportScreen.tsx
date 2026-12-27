import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { sendReport, type ReportReason, type ReportTarget } from "~/api/den";
import { go } from "~/lib/go";
import { useAction } from "~/lib/useAction";
import { Button, TextButton } from "~/ui/Button";
import { Card, Notice } from "~/ui/blocks";
import { Field } from "~/ui/Field";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { block } from "./blocks";

// the backend's MAX_REPORT_NOTE_LENGTH
const NOTE_MAX_LENGTH = 500;
const REASONS: { id: ReportReason; label: string }[] = [
  { id: "harassment", label: "Harassment or threats" },
  { id: "hate", label: "Hate" },
  { id: "sexual", label: "Sexual content" },
  { id: "spam", label: "Spam" },
  { id: "other", label: "Something else" },
];

/** reporting a message or a person to tyler. */
export function ReportScreen({ name, content, target, authorId }: { name: string; content: string | undefined; target: ReportTarget; authorId: string | undefined }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, run, notice } = useAction();

  if (sent) {
    return (
      <Screen>
        <Text>Thanks. Tyler&apos;s been told, and will look at it within a day.</Text>
        {authorId && (
          <Button
            label={`Block ${name} too`}
            onPress={() => {
              block({ name, authorId });
              router.back();
            }}
          />
        )}
        <Button label="Done" filled onPress={() => router.back()} />
      </Screen>
    );
  }
  const send = async () => {
    if (reason !== null) setSent(await run(() => sendReport(target, reason, note.trim())));
  };
  return (
    <Screen>
      <Card>
        <Text tone="accentSoft">{name}</Text>
        {content && <Text>{content}</Text>}
      </Card>
      <Text>What&apos;s wrong?</Text>
      <View accessibilityRole="radiogroup">
        {REASONS.map(({ id, label }) => (
          <Button key={id} label={label} selected={reason === id} onPress={() => setReason(id)} />
        ))}
      </View>
      <Field label="Anything else? (optional)" value={note} onChangeText={setNote} multiline maxLength={NOTE_MAX_LENGTH} />
      <Notice {...notice} />
      <Button label="Send report" tone="red" filled busy={busy} disabled={reason === null} onPress={send} />
      <TextButton label="see the house rules" tone="muted" onPress={() => go("/rules")} />
    </Screen>
  );
}
