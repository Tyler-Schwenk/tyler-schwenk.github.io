import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Member } from "~/api/den";
import { pickPicture } from "~/api/pictures";
import { PersonLook } from "~/features/room/People";
import { useAction } from "~/lib/useAction";
import { useKeepEdits } from "~/lib/useKeepEdits";
import { adoptMember, authedRequest, changeGuest, useLoggedIn, useSession } from "~/session/session";
import { GAP } from "~/theme/theme";
import { Button, TextButton } from "~/ui/Button";
import { Notice, Section } from "~/ui/blocks";
import { Field } from "~/ui/Field";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { askForProfile } from "./askForProfile";
import { DancerPicker } from "./DancerPicker";
import { NAME_MAX_LENGTH, nameProblem } from "./validation";

const PICTURE_PX = 84;

function Picture() {
  const photoId = useSession((state) => state.me.photoId);
  const { busy, run, notice } = useAction();
  const upload = async () => {
    if (!(await askForProfile("picture"))) return;
    await run(async () => {
      const form = await pickPicture(true);
      if (form) adoptMember(await authedRequest<Member>("/den/me/photo", "couldn't upload your picture", { method: "PUT", form }));
    });
  };
  const remove = () => run(async () => adoptMember(await authedRequest<Member>("/den/me/photo", "couldn't remove your picture", { method: "DELETE" })));
  return (
    <Section name="Or your own picture">
      <View style={styles.picture}>
        {photoId !== null && <PersonLook avatar={0} photoId={photoId} heightPx={PICTURE_PX} />}
        <View style={styles.pictureButtons}>
          <Button label={photoId === null ? "Pick a picture" : "Change it"} icon="camera" busy={busy} onPress={upload} />
          {photoId !== null && <TextButton label="go back to your dancer" tone="muted" disabled={busy} onPress={remove} />}
        </View>
      </View>
      <Text variant="small" tone="muted">
        Everyone in the room sees it, and it stays in the replays of the sets you were at.
      </Text>
      <Notice {...notice} />
    </Section>
  );
}

/** who they are in the rooms. guests keep it on this phone, members on their profile. */
export function ProfileScreen() {
  const me = useSession((state) => state.me);
  const loggedIn = useLoggedIn();
  const [name, setName] = useState(me.name);
  const [avatar, setAvatar] = useState(me.avatar);
  const { busy, run, notice } = useAction();
  const problem = nameProblem(name);
  const changed = name.trim() !== me.name || avatar !== me.avatar;
  useKeepEdits(changed);

  const save = async () => {
    if (problem) return;
    await run(async () => {
      if (!loggedIn) {
        changeGuest({ name: name.trim(), avatar, isMadeUp: false });
        return;
      }
      const json = { name: name.trim(), ...(avatar === null ? {} : { avatar }) };
      adoptMember(await authedRequest<Member>("/den/me", "couldn't save your profile", { method: "PATCH", json }));
    }, "Saved.");
  };

  return (
    <Screen>
      <Field label="Name" value={name} onChangeText={setName} problem={problem} hint="What the rooms call you." maxLength={NAME_MAX_LENGTH} autoCorrect={false} />
      <Section name="Your dancer">
        <DancerPicker picked={me.photoId === null ? avatar : null} onPick={setAvatar} />
        {me.photoId !== null && (
          <Text variant="small" tone="muted">
            You&apos;re using your own picture. Take it off below to dance as one of these.
          </Text>
        )}
      </Section>
      <Notice {...notice} />
      <Button label="Save" filled busy={busy} disabled={!changed || problem !== null} onPress={save} />
      <Picture />
    </Screen>
  );
}

const styles = StyleSheet.create({
  picture: { flexDirection: "row", alignItems: "center", gap: GAP.md },
  pictureButtons: { flex: 1, alignItems: "flex-start" },
});
