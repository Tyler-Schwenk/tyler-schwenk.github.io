import { useState } from "react";
import { View } from "react-native";
import { DJ_GUEST_HANDLE_MAX_LENGTH, DJ_GUEST_NAME_MAX_LENGTH, DJ_GUEST_NOTE_MAX_LENGTH } from "@/app/opium-den/djApi";
import { GUIDE_INTRO } from "@/components/opium-den/djSetupText";
import { handleFromName, handleProblem } from "@/components/opium-den/handles";
import type { Member } from "~/api/den";
import { askForProfile } from "~/features/account/askForProfile";
import { go } from "~/lib/go";
import { useAction } from "~/lib/useAction";
import { adoptMember, authedRequest, useLoggedIn } from "~/session/session";
import { Button, TextButton } from "~/ui/Button";
import { Notice } from "~/ui/blocks";
import { Field } from "~/ui/Field";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";

function RequestForm() {
  const [name, setName] = useState("");
  const [typedHandle, setTypedHandle] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const { busy, run, notice } = useAction();
  const handle = typedHandle ?? handleFromName(name);
  const problems = { name: name.trim() ? null : "What do you play as?", handle: handle ? handleProblem(handle) : "Pick a handle." };
  const ask = async () => {
    setTried(true);
    if (problems.name || problems.handle) return;
    const json = { name: name.trim(), handle, note: note.trim() };
    await run(async () => adoptMember(await authedRequest<Member>("/den/me/dj", "couldn't send your request", { method: "POST", json })));
  };
  return (
    <>
      <Field label="DJ name" value={name} onChangeText={setName} problem={tried ? problems.name : null} maxLength={DJ_GUEST_NAME_MAX_LENGTH} autoCorrect={false} />
      <Field
        label="Handle"
        value={handle}
        onChangeText={(text) => setTypedHandle(text.toLowerCase())}
        problem={tried || typedHandle ? problems.handle : null}
        hint={`Your page's address and your stream's name. You can't change it later.`}
        maxLength={DJ_GUEST_HANDLE_MAX_LENGTH}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Field
        label="Anything Tyler should know? (optional)"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={DJ_GUEST_NOTE_MAX_LENGTH}
        placeholder="What you play, who you know here..."
      />
      <Notice {...notice} />
      <Button label="Ask to join" filled busy={busy} onPress={ask} />
    </>
  );
}

/** the booth before there's a dj account: what it is, and asking for one. */
export function BecomeDj() {
  const loggedIn = useLoggedIn();
  return (
    <Screen>
      <Text variant="heading">Play your own sets here</Text>
      <Text tone="muted">{GUIDE_INTRO}</Text>
      <Text tone="muted">You need decks (or DJ software) and a laptop to stream from. Tyler lets each DJ in by hand, so there can be a bit of a wait.</Text>
      {loggedIn ? <RequestForm /> : <Button label="Become a DJ" filled onPress={() => askForProfile("dj")} />}
      <View>
        {!loggedIn && <TextButton label="DJ here already? log in" onPress={() => go("/join?login=1")} />}
        <TextButton label="see what setup involves" tone="muted" onPress={() => go("/booth/guide")} />
      </View>
    </Screen>
  );
}
