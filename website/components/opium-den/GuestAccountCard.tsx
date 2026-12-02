"use client";

import { useState, type FormEvent } from "react";
import { adminRequest, errorMessage, jsonBody, useAdminFetch } from "@/app/admin/adminApi";
import { Button, Card, Field, FlashMessage, useFlash, useInputClass } from "@/app/admin/ui";
import {
  DJ_GUEST_PASSWORD_MIN_LENGTH,
  DJ_GUESTS_PATH,
  requestDjPasswordReset,
  type DjGuestMe,
} from "@/app/opium-den/djApi";
import { PasswordInput } from "./DenForm";

const ME_PATH = `${DJ_GUESTS_PATH}/me`;
const PASSWORD_PATH = `${ME_PATH}/password`;

/**
 * the email tyler reaches them at (and the "you're in" email went to). only tyler sees it,
 * so it's here and not on the page card. saving sends just the email; the backend leaves
 * the rest alone.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the dj.
 * @param {(me: DjGuestMe) => void} props.onChange - called with the profile once it's saved.
 * @returns {JSX.Element} the form.
 */
function EmailForm({ me, onChange }: { me: DjGuestMe; onChange: (me: DjGuestMe) => void }) {
  const inputClass = useInputClass();
  const adminFetch = useAdminFetch();
  const [email, setEmail] = useState(me.email ?? "");
  const [saving, setSaving] = useState(false);
  const [flash, showFlash] = useFlash();
  const changed = email.trim() !== (me.email ?? "");

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!changed) return;
    setSaving(true);
    try {
      const updated = await adminRequest<DjGuestMe>(
        adminFetch,
        ME_PATH,
        "couldn't save your email",
        jsonBody("PATCH", { email: email.trim() || null })
      );
      if (updated) {
        onChange(updated);
        setEmail(updated.email ?? "");
        showFlash("success", "Email saved.");
      }
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setSaving(false);
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <Field label="Email (only Tyler sees it)" htmlFor="account-email">
        <input
          id="account-email"
          type="email"
          className={inputClass}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          autoCapitalize="none"
        />
      </Field>
      <Button type="submit" size="sm" variant="primary" className="self-end" disabled={!changed || saving}>
        {saving ? "Saving..." : "Save email"}
      </Button>
      <FlashMessage flash={flash} />
    </form>
  );
}

/**
 * what's wrong with a new password pair, if anything.
 *
 * @param {string} next - the new password.
 * @param {string} again - it typed again.
 * @returns {string | null} the problem, or null when it's good.
 */
function newPasswordProblem(next: string, again: string): string | null {
  if (next.length < DJ_GUEST_PASSWORD_MIN_LENGTH) return `The new password needs at least ${DJ_GUEST_PASSWORD_MIN_LENGTH} characters.`;
  if (again !== next) return "The new passwords don't match.";
  return null;
}

/**
 * for someone who's logged in but forgot their current password: emails them a reset
 * link, to the saved email. without one there's nowhere to send it, so it says to add one;
 * the backend doesn't send any while they're waiting on tyler, so it says to message him.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the dj.
 * @returns {JSX.Element} the line and its button.
 */
function ForgotCurrentPassword({ me }: { me: DjGuestMe }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  if (me.is_waiting) {
    return <p className="text-xs text-den-faint">Forgot it? Message Tyler. Reset links work once he&apos;s let you in.</p>;
  }
  if (!me.email) {
    return <p className="text-xs text-den-faint">Forgot it? Add an email above so we can send you a reset link.</p>;
  }
  if (state === "sent") {
    return <p className="text-xs text-den-muted">Reset link sent to {me.email}. It works once, for an hour.</p>;
  }

  const send = async () => {
    setState("sending");
    setError(null);
    try {
      await requestDjPasswordReset(me.username);
      setState("sent");
    } catch (err) {
      setError(errorMessage(err));
      setState("idle");
    }
  };

  return (
    <p className="text-xs text-den-faint">
      Forgot it?{" "}
      <button type="button" onClick={send} disabled={state === "sending"} className="underline hover:text-den-accent-soft">
        {state === "sending" ? "Sending..." : "Email me a reset link"}
      </button>
      {error && <span className="ml-2 text-den-accent-soft">{error}</span>}
    </p>
  );
}

/**
 * changing their login password: the current one, then the new one twice. what's wrong
 * shows when they try, not as a greyed out button. a forgotten one can be reset by email
 * (ForgotCurrentPassword), or by tyler from the DJ admin page.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the dj.
 * @returns {JSX.Element} the form.
 */
function PasswordForm({ me }: { me: DjGuestMe }) {
  const adminFetch = useAdminFetch();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [flash, showFlash] = useFlash();

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const found = current ? newPasswordProblem(next, again) : "Put in your current password first.";
    setProblem(found);
    if (found) return;
    setSaving(true);
    try {
      await adminRequest(
        adminFetch,
        PASSWORD_PATH,
        "couldn't change your password",
        jsonBody("PUT", { current_password: current, new_password: next })
      );
      setCurrent("");
      setNext("");
      setAgain("");
      showFlash("success", "Password changed. Use the new one next time you log in.");
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setSaving(false);
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <Field label="Current password" htmlFor="account-current-password">
        <PasswordInput
          id="account-current-password"
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        />
      </Field>
      <Field label="New password" htmlFor="account-new-password">
        <PasswordInput
          id="account-new-password"
          autoComplete="new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
        />
      </Field>
      <Field label="New password again" htmlFor="account-new-password-again">
        <PasswordInput
          id="account-new-password-again"
          autoComplete="new-password"
          value={again}
          onChange={(event) => setAgain(event.target.value)}
        />
      </Field>
      {problem && (
        <p role="alert" className="text-sm text-den-accent-soft">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ForgotCurrentPassword me={me} />
        <Button type="submit" size="sm" variant="primary" disabled={saving}>
          {saving ? "Changing..." : "Change password"}
        </Button>
      </div>
      <FlashMessage flash={flash} />
    </form>
  );
}

/**
 * the booth's account tab: their login handle, their private email, their login password,
 * and log out. tyler's on the admin login, so his password isn't here.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the dj.
 * @param {(me: DjGuestMe) => void} props.onChange - called with the profile after a save.
 * @param {() => void} props.onLogout - logs out.
 * @returns {JSX.Element} the cards.
 */
export default function GuestAccountCard({
  me,
  onChange,
  onLogout,
}: {
  me: DjGuestMe;
  onChange: (me: DjGuestMe) => void;
  onLogout: () => void;
}) {
  return (
    <>
      <Card className="mb-4 flex flex-col gap-4 p-4">
        <div>
          <h2 className="font-semibold text-den-ink">Login</h2>
          {me.is_admin_dj ? (
            <p className="mt-1 text-sm text-den-muted">You&apos;re on the admin login, so this booth signs in and out with it.</p>
          ) : (
            <p className="mt-1 text-sm text-den-muted">
              You log in as <span className="font-den-mono text-den-ink">{me.username}</span>. Handles can&apos;t change,
              since they&apos;re your page&apos;s address and your stream&apos;s mount; ask Tyler if you really need to.
            </p>
          )}
        </div>
        <EmailForm me={me} onChange={onChange} />
      </Card>
      <Card className="mb-4 flex flex-col gap-4 p-4">
        <h2 className="font-semibold text-den-ink">Password</h2>
        {me.is_admin_dj ? (
          <p className="text-sm text-den-muted">You&apos;re on the admin login, so your password is the admin one.</p>
        ) : (
          <PasswordForm me={me} />
        )}
      </Card>
      <Button onClick={onLogout} className="mt-2">
        Log out
      </Button>
    </>
  );
}
