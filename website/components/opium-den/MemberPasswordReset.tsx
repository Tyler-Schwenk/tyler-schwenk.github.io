"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { BOOTH_RESET_PARAM, DEN_PATH, confirmPasswordReset } from "@/app/opium-den/djApi";
import { NewPasswordForm } from "./GuestPasswordReset";

/** a new password for someone with a profile in the phone app, whose email got opened somewhere without it. */
export default function MemberPasswordReset() {
  const token = useSearchParams().get(BOOTH_RESET_PARAM);
  const [done, setDone] = useState(false);

  if (!token) {
    return <p>That link&apos;s missing its code. Open it from the email again, or ask for a new one from the app&apos;s log in page.</p>;
  }
  if (done) {
    return (
      <p role="status">That&apos;s your new password. Log in with it in the app, everywhere you were logged in before.</p>
    );
  }
  return (
    <NewPasswordForm
      intro="Pick a new one for your profile in the app. If you're a DJ, it's your booth's too."
      submitLabel="Set password"
      onSave={async (password) => {
        await confirmPasswordReset(DEN_PATH, token, password);
        setDone(true);
      }}
    />
  );
}
