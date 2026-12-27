import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { errorText } from "~/api/client";
import { requestPasswordReset, type Login, type Member } from "~/api/den";
import { useAction } from "~/lib/useAction";
import { player } from "~/player/player";
import { adoptMember, authedRequest, reloadMember, signedIn, signOut, useSession } from "~/session/session";
import { Button, TextButton } from "~/ui/Button";
import { Card, Loading, Notice, Problem, Section } from "~/ui/blocks";
import { Field, PasswordField } from "~/ui/Field";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { emailProblem, newPasswordProblem } from "./validation";

function EmailForm({ member }: { member: Member }) {
  const [email, setEmail] = useState(member.email ?? "");
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const { busy, run, notice } = useAction();
  const changed = email.trim() !== (member.email ?? "");
  const problem = emailProblem(email);
  const save = async () => {
    setTried(true);
    if (problem) return;
    const json = { email: email.trim(), current_password: password };
    const saved = await run(async () => adoptMember(await authedRequest<Member>("/den/me/email", "couldn't change your email", { method: "PUT", json })), "Email changed. Log in with the new one from now on.");
    if (saved) setPassword("");
  };
  return (
    <Section name="Email">
      <Field label="Email" value={email} onChangeText={setEmail} problem={tried ? problem : null} hint="How you log in. Nobody sees it but Tyler." autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" />
      {changed && <PasswordField label="Your password, to change it" value={password} onChangeText={setPassword} />}
      <Notice {...notice} />
      {changed && <Button label="Save email" busy={busy} disabled={!password} onPress={save} />}
    </Section>
  );
}

function PasswordForm({ member }: { member: Member }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [tried, setTried] = useState(false);
  const change = useAction();
  const reset = useAction();
  const problem = newPasswordProblem(next);
  const save = async () => {
    setTried(true);
    if (problem) return;
    const json = { current_password: current, new_password: next };
    const saved = await change.run(async () => signedIn(await authedRequest<Login>("/den/me/password", "couldn't change your password", { method: "PUT", json })), "Password changed. Other phones have been logged out.");
    if (!saved) return;
    setCurrent("");
    setNext("");
    setTried(false);
  };
  const { email } = member;
  return (
    <Section name="Password">
      <PasswordField label="Current password" value={current} onChangeText={setCurrent} />
      <PasswordField isNew label="New password" value={next} onChangeText={setNext} problem={tried ? problem : null} />
      <Notice {...change.notice} />
      <Button label="Change password" busy={change.busy} disabled={!current || !next} onPress={save} />
      {email !== null && (
        <>
          <TextButton label="forgot it? email me a reset link" tone="muted" disabled={reset.busy} onPress={() => reset.run(() => requestPasswordReset(email), `Sent to ${email}. It works once, for an hour.`)} />
          <Notice {...reset.notice} />
        </>
      )}
    </Section>
  );
}

const PROFILE_GOES = "Your name, picture, login, and everything you've said and every visit in the live rooms and their replays.";
const DJ_GOES = "Your DJ page, photo, links and stream password, and every set of yours with its recording and cover. Sets you joined someone else on stay, without your name.";

function DeleteForm({ member }: { member: Member }) {
  const [open, setOpen] = useState<"dj" | "all" | null>(null);
  const [password, setPassword] = useState("");
  const { busy, run, notice, say } = useAction();
  const json = { current_password: password };

  const deleteDj = async () => {
    const isGone = await run(async () => adoptMember(await authedRequest<Member>("/den/me/dj/delete", "couldn't delete your DJ account", { method: "POST", json })));
    if (!isGone) return;
    setOpen(null);
    setPassword("");
  };
  const deleteAll = async () => {
    try {
      await authedRequest("/den/me/delete", "couldn't delete your account", { method: "POST", json });
    } catch (err) {
      say(errorText(err), true);
      return;
    }
    player.stop();
    signOut();
    router.dismissTo("/you");
  };
  const confirm = () =>
    Alert.alert(open === "dj" ? "Delete your DJ account?" : "Delete your account?", "There's no undo.", [
      { text: "Delete", style: "destructive", onPress: open === "dj" ? deleteDj : deleteAll },
      { text: "Cancel", style: "cancel" },
    ]);

  if (open === null) {
    return (
      <Section name="Delete">
        {member.dj && <TextButton label="delete your DJ account, and keep your profile" tone="accentSoft" onPress={() => setOpen("dj")} />}
        <TextButton label="delete your account" tone="accentSoft" onPress={() => setOpen("all")} />
        <Notice {...notice} />
      </Section>
    );
  }
  return (
    <Section name="Delete">
      <Card urgent>
        <Text>What goes, for good:</Text>
        {open === "all" && <Text tone="muted">{PROFILE_GOES}</Text>}
        {member.dj && <Text tone="muted">{DJ_GOES}</Text>}
        <PasswordField label="Your password" value={password} onChangeText={setPassword} />
        <Notice {...notice} />
        <Button label={open === "dj" ? "Delete DJ account" : "Delete account"} tone="red" filled busy={busy} disabled={!password} onPress={confirm} />
        <TextButton label="keep it" onPress={() => setOpen(null)} />
      </Card>
    </Section>
  );
}

/** the login itself: email, password, logging out, and deleting it all. */
export function AccountScreen() {
  const member = useSession((state) => state.member);
  const loggedIn = useSession((state) => state.token !== null);
  if (!loggedIn) {
    return (
      <Screen>
        <Text>You&apos;re not logged in on this phone.</Text>
        <Button label="Log in" onPress={() => router.replace("/join?login=1")} />
      </Screen>
    );
  }
  if (member === null) return <MissingAccount />;
  const logOut = () => {
    signOut();
    router.dismissTo("/you");
  };
  return (
    <Screen>
      {member.is_admin_member ? (
        <Text>This is the site&apos;s admin login. Its email and password are changed on the website, and it can&apos;t be deleted from here.</Text>
      ) : (
        <>
          <EmailForm key={member.email} member={member} />
          <PasswordForm member={member} />
        </>
      )}
      <Button label="Log out" onPress={logOut} />
      {!member.is_admin_member && <DeleteForm member={member} />}
    </Screen>
  );
}

/** logged in, but their account hasn't loaded yet, usually from being offline. */
export function MissingAccount() {
  const { error, refetch } = useQuery({ queryKey: ["account"], queryFn: loadAccount, staleTime: 0, retry: false });
  return <Screen onRefresh={refetch}>{error ? <Problem message={errorText(error)} onRetry={refetch} /> : <Loading what="your account" />}</Screen>;
}

async function loadAccount(): Promise<true> {
  if (!(await reloadMember())) throw new Error("couldn't load your account. check your connection and try again.");
  return true;
}
