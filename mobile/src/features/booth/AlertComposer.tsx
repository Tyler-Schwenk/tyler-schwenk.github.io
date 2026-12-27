import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Alert } from "react-native";
import { plural } from "@/app/admin/format";
import { DJ_ALERT_BODY_MAX_LENGTH, DJ_ALERT_SUBJECT_MAX_LENGTH, DJ_ALERTS_PATH, djGuestAlertSubject, type DjAlertSendResult } from "@/app/opium-den/djApi";
import { queryClient, queryKeys } from "~/api/queries";
import { useAction } from "~/lib/useAction";
import { authedRequest } from "~/session/session";
import { Button } from "~/ui/Button";
import { Notice, Section } from "~/ui/blocks";
import { Field } from "~/ui/Field";
import { Text } from "~/ui/Text";

/** what to say once it's sent. */
export function sentSummary(result: DjAlertSendResult): string {
  const labelled = result.labelled_set_id === null ? "" : " It's your set's title and description now too.";
  const refused = result.failed_count ? ` The mail server turned away ${plural(result.failed_count, "address", "addresses")}.` : "";
  return `Sent to ${plural(result.sent, "person", "people")}.${labelled}${refused}`;
}

/** telling everyone they're on: a notification to phones and an email to the rest, once a set. */
export function AlertComposer({ name }: { name: string }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const { busy, run, notice, say } = useAction();
  const { data: audience } = useQuery({
    queryKey: ["alert-audience"],
    queryFn: () => authedRequest<{ subscribers: number }>(`${DJ_ALERTS_PATH}/audience`, "couldn't load how many it'd go to"),
  });
  const count = audience?.subscribers ?? 0;
  const people = plural(count, "person", "people");

  const send = () =>
    run(async () => {
      const json = { subject: subject.trim() || null, body: body.trim() };
      const result = await authedRequest<DjAlertSendResult>(`${DJ_ALERTS_PATH}/send`, "couldn't send the alert", { method: "POST", json });
      setSubject("");
      setBody("");
      say(sentSummary(result));
      queryClient.invalidateQueries({ queryKey: queryKeys.mySets });
    });
  const confirm = () =>
    Alert.alert(`Send to ${people}?`, "It can't be unsent, and it's one per set.", [
      { text: "Send", onPress: send },
      { text: "Cancel", style: "cancel" },
    ]);

  return (
    <Section name="Tell people">
      <Text tone="muted">
        {audience?.subscribers === 0
          ? "Nobody's asked to hear about you yet. They can from your page, or by turning on notifications."
          : `Goes to the ${people} who asked to hear about you, as a notification or an email. It names your set too.`}
      </Text>
      <Field label="Title" value={subject} onChangeText={setSubject} placeholder={djGuestAlertSubject(name)} maxLength={DJ_ALERT_SUBJECT_MAX_LENGTH} />
      <Field label="Message" value={body} onChangeText={setBody} placeholder="What's the set?" multiline maxLength={DJ_ALERT_BODY_MAX_LENGTH} />
      <Notice {...notice} />
      <Button label={`Send to ${people}`} tone="red" filled busy={busy} disabled={!body.trim() || count === 0} onPress={confirm} />
    </Section>
  );
}
