import { router } from "expo-router";
import { useState } from "react";
import { confirmPasswordReset } from "~/api/den";
import { useAction } from "~/lib/useAction";
import { signedIn } from "~/session/session";
import { Button } from "~/ui/Button";
import { Notice, Problem } from "~/ui/blocks";
import { PasswordField } from "~/ui/Field";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { newPasswordProblem } from "./validation";

/** where a password email's link lands when the app opens it. */
export function ResetScreen({ resetToken }: { resetToken: string | undefined }) {
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const { busy, run, notice } = useAction();
  const problem = newPasswordProblem(password);
  if (!resetToken) {
    return (
      <Screen>
        <Problem message="That link's missing its code. Open it from the email again, or ask for a new one from the log in page." />
      </Screen>
    );
  }
  const save = async () => {
    setTried(true);
    if (problem) return;
    if (await run(async () => signedIn(await confirmPasswordReset(resetToken, password)))) router.replace("/you");
  };
  return (
    <Screen>
      <Text>Pick a new password. You&apos;ll be logged in on this phone, and logged out everywhere else.</Text>
      <PasswordField isNew label="New password" value={password} onChangeText={setPassword} problem={tried ? problem : null} onSubmitEditing={save} />
      <Notice {...notice} />
      <Button label="Save it" filled busy={busy} onPress={save} />
    </Screen>
  );
}
