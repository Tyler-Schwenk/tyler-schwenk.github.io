import { router, Stack } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { View, type TextInput } from "react-native";
import { logIn, requestPasswordReset, signUp } from "~/api/den";
import { go } from "~/lib/go";
import { useAction } from "~/lib/useAction";
import { signedIn, useSession } from "~/session/session";
import { Button, TextButton } from "~/ui/Button";
import { Notice } from "~/ui/blocks";
import { DANCERS } from "~/ui/dancers/dancers";
import { Field, PasswordField } from "~/ui/Field";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { finishAsking, type ProfileReason } from "./askForProfile";
import { DancerPicker } from "./DancerPicker";
import { emailProblem, NAME_MAX_LENGTH, nameProblem, newPasswordProblem } from "./validation";

const REASONS: Record<ProfileReason, string> = {
  chat: "Make a profile to chat. It's a name, a dancer and a login, and then you're straight back in the room.",
  dj: "Being a DJ here starts with a profile. After this you pick your DJ name.",
  picture: "Make a profile to use your own picture.",
};
const NO_REASON = "A profile keeps your name and dancer on every phone, and lets you chat. Listening never needs one.";

type Step = "login" | "forgot" | "account" | "look";

function LogIn({ onStep }: { onStep: (step: Step) => void }) {
  const expired = useSession((state) => state.notice);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const passwordBox = useRef<ComponentRef<typeof TextInput>>(null);
  const { busy, run, notice, say } = useAction();
  const submit = async () => {
    if (!login.trim() || !password) {
      say("Put in your email (or DJ handle) and your password.", true);
      return;
    }
    if (await run(async () => signedIn(await logIn(login.trim(), password)))) router.back();
  };
  return (
    <>
      {expired && <Notice text={expired} />}
      <Field
        label="Email or DJ handle"
        value={login}
        onChangeText={setLogin}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        keyboardType="email-address"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordBox.current?.focus()}
      />
      <PasswordField ref={passwordBox} label="Password" value={password} onChangeText={setPassword} onSubmitEditing={submit} returnKeyType="go" />
      <Notice {...notice} />
      <Button label="Log in" filled busy={busy} onPress={submit} />
      <View>
        <TextButton label="forgot your password?" tone="muted" onPress={() => onStep("forgot")} />
        <TextButton label="new here? create a profile" onPress={() => onStep("account")} />
      </View>
    </>
  );
}

function Forgot({ onStep }: { onStep: (step: Step) => void }) {
  const [login, setLogin] = useState("");
  const { busy, run, notice } = useAction();
  const send = () => run(() => requestPasswordReset(login.trim()), "If there's an account under that, a link to set a new password is on its way. It works once, for an hour.");
  return (
    <>
      <Text>Put in your email or DJ handle and you&apos;ll get a link to set a new password.</Text>
      <Field label="Email or DJ handle" value={login} onChangeText={setLogin} autoCapitalize="none" autoCorrect={false} autoComplete="username" keyboardType="email-address" />
      <Notice {...notice} />
      <Button label="Send the link" filled busy={busy} disabled={!login.trim()} onPress={send} />
      <TextButton label="back to logging in" onPress={() => onStep("login")} />
    </>
  );
}

/** two steps on one form: the login, then who they'll be, filled in with who they've been. */
function CreateProfile({ step, onStep }: { step: "account" | "look"; onStep: (step: Step) => void }) {
  const me = useSession((state) => state.me);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState(me.isMadeUp ? "" : me.name);
  const [avatar, setAvatar] = useState(() => me.avatar ?? Math.floor(Math.random() * DANCERS.length));
  const [tried, setTried] = useState(false);
  const passwordBox = useRef<ComponentRef<typeof TextInput>>(null);
  const { busy, run, notice } = useAction();
  const problems = { email: emailProblem(email), password: newPasswordProblem(password), name: nameProblem(name) };

  const next = () => {
    const isGood = !problems.email && !problems.password;
    setTried(!isGood);
    if (isGood) onStep("look");
  };
  const create = async () => {
    setTried(true);
    if (problems.name) return;
    if (await run(async () => signedIn(await signUp({ email: email.trim(), password, name: name.trim(), avatar })))) router.back();
  };

  if (step === "account") {
    return (
      <>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          problem={tried ? problems.email : null}
          hint="For logging in and resetting your password. No newsletter, and nobody sees it."
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordBox.current?.focus()}
        />
        <PasswordField ref={passwordBox} isNew label="Password" value={password} onChangeText={setPassword} problem={tried ? problems.password : null} onSubmitEditing={next} returnKeyType="next" />
        <Button label="Next" filled onPress={next} />
        <TextButton label="got a profile? log in" onPress={() => onStep("login")} />
      </>
    );
  }
  return (
    <>
      <Field label="Name" value={name} onChangeText={setName} problem={tried ? problems.name : null} hint="What the room calls you. Change it any time." maxLength={NAME_MAX_LENGTH} autoCorrect={false} />
      <DancerPicker picked={avatar} onPick={setAvatar} />
      <Text variant="small" tone="muted">
        You can swap your dancer for your own picture after this, in You.
      </Text>
      <Text variant="small" tone="muted">
        Making a profile means you&apos;re fine with the{" "}
        <Text variant="small" accessibilityRole="link" onPress={() => go("/rules")} style={{ textDecorationLine: "underline" }}>
          house rules
        </Text>{" "}
        and the{" "}
        <Text variant="small" accessibilityRole="link" onPress={() => go("/privacy")} style={{ textDecorationLine: "underline" }}>
          privacy notes
        </Text>
        .
      </Text>
      <Notice {...notice} />
      <Button label="Create profile" filled busy={busy} onPress={create} />
      <TextButton label="back" tone="muted" onPress={() => onStep("account")} />
    </>
  );
}

/** the way in, over whatever they were doing: make a profile or log in, or don't. */
export function JoinScreen({ reason, toLogIn }: { reason: ProfileReason | undefined; toLogIn: boolean }) {
  const [step, setStep] = useState<Step>(toLogIn ? "login" : "account");
  useEffect(() => finishAsking, []);
  const isCreating = step === "account" || step === "look";
  return (
    <Screen>
      <Stack.Screen options={{ title: isCreating ? "Create profile" : "Log in" }} />
      {step === "account" && <Text>{reason ? REASONS[reason] : NO_REASON}</Text>}
      {isCreating ? <CreateProfile step={step} onStep={setStep} /> : step === "login" ? <LogIn onStep={setStep} /> : <Forgot onStep={setStep} />}
    </Screen>
  );
}
