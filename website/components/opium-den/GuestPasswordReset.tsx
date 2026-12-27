"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { errorMessage } from "@/app/admin/adminApi";
import {
  DJ_GUESTS_PATH,
  DJ_GUEST_PASSWORD_MIN_LENGTH,
  confirmPasswordReset,
  requestDjPasswordReset,
} from "@/app/opium-den/djApi";
import {
  DEN_INPUT_CLASS,
  DEN_LINK_CLASS,
  DenButton,
  DenField,
  PasswordInput,
  fieldErrorProps,
} from "./DenForm";

/**
 * asking for a reset link, under the booth's log in: their handle or email, then a line
 * saying it's on its way. the backend never says whether anyone matched (so nobody can
 * fish for who's a dj), so neither does this.
 *
 * @param {object} props
 * @param {string} [props.initialLogin] - what they'd typed as their handle, to start with.
 * @param {() => void} props.onClose - hides it again.
 * @returns {JSX.Element} the form, or the "check your email" note.
 */
export function ResetLinkRequest({
  initialLogin = "",
  onClose,
}: {
  initialLogin?: string;
  onClose: () => void;
}) {
  const [login, setLogin] = useState(initialLogin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!login.trim()) {
      setError("Put in your handle or the email you signed up with.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await requestDjPasswordReset(login.trim());
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <div role="status" className="border border-den-ink bg-den-raised p-4 text-sm">
        <p className="font-semibold">Check your email.</p>
        <p className="mt-1 text-den-muted">
          If that&apos;s a DJ here with an email on file, a link to set a new password is on its
          way. It works once, for an hour. Nothing after a few minutes? Check spam, or message
          Tyler.
        </p>
        <button
          type="button"
          onClick={onClose}
          className={`mt-3 font-den-mono text-[11px] uppercase ${DEN_LINK_CLASS}`}
        >
          Done
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-3 border border-den-ink bg-den-raised p-4"
    >
      <p className="text-sm font-semibold">Reset your password</p>
      <DenField label="Handle or email" htmlFor="reset-login" error={error}>
        <input
          id="reset-login"
          className={DEN_INPUT_CLASS}
          value={login}
          onChange={(event) => setLogin(event.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
          {...fieldErrorProps("reset-login", error)}
        />
      </DenField>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <DenButton disabled={busy} className="px-5 py-2 text-sm">
          {busy ? "Sending..." : "Email me a link"}
        </DenButton>
        <button
          type="button"
          onClick={onClose}
          className="font-den-mono text-[11px] uppercase text-den-muted transition-colors hover:text-den-accent-soft"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * setting a new password from a reset email's link: the new one twice. what's wrong shows
 * when they try, including a link that's expired or been used.
 *
 * @param {object} props
 * @param {string} props.intro - what it's the password for.
 * @param {string} props.submitLabel - the button.
 * @param {(password: string) => Promise<void>} props.onSave - sets it. what it throws is shown.
 * @param {ReactNode} [props.children] - anything next to the button.
 * @returns {JSX.Element} the form.
 */
export function NewPasswordForm({
  intro,
  submitLabel,
  onSave,
  children,
}: {
  intro: string;
  submitLabel: string;
  onSave: (password: string) => Promise<void>;
  children?: ReactNode;
}) {
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found =
      next.length < DJ_GUEST_PASSWORD_MIN_LENGTH
        ? `At least ${DJ_GUEST_PASSWORD_MIN_LENGTH} characters.`
        : again !== next
          ? "The two don't match."
          : null;
    setProblem(found);
    if (found) return;
    setBusy(true);
    try {
      await onSave(next);
    } catch (err) {
      setProblem(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex max-w-md flex-col gap-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Set a new password.</h2>
        <p className="mt-1 text-den-muted">{intro}</p>
      </div>
      <DenField
        label="New password"
        htmlFor="reset-new-password"
        hint={`At least ${DJ_GUEST_PASSWORD_MIN_LENGTH} characters.`}
      >
        <PasswordInput
          id="reset-new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
          autoComplete="new-password"
          {...fieldErrorProps("reset-new-password", problem)}
        />
      </DenField>
      <DenField label="New password again" htmlFor="reset-new-password-again">
        <PasswordInput
          id="reset-new-password-again"
          value={again}
          onChange={(event) => setAgain(event.target.value)}
          autoComplete="new-password"
        />
      </DenField>
      {problem && (
        <p id="reset-new-password-error" role="alert" className="text-sm text-den-accent-soft">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <DenButton disabled={busy}>{busy ? "Saving..." : submitLabel}</DenButton>
        {children}
      </div>
    </form>
  );
}

/**
 * a dj's new password, from the booth's ?reset=. it logs them straight in.
 *
 * @param {object} props
 * @param {string} props.token - the token from the link.
 * @param {(token: string) => void} props.onToken - keeps the login it hands back, opening their booth.
 * @param {() => void} props.onCancel - back to logging in.
 * @returns {JSX.Element} the form.
 */
export function ResetPasswordPanel({
  token,
  onToken,
  onCancel,
}: {
  token: string;
  onToken: (token: string) => void;
  onCancel: () => void;
}) {
  return (
    <NewPasswordForm
      intro="Pick a new one for logging in to your booth. You'll go straight in."
      submitLabel="Set password and log in"
      onSave={async (password) => onToken(await confirmPasswordReset(DJ_GUESTS_PATH, token, password))}
    >
      <button
        type="button"
        onClick={onCancel}
        className="font-den-mono text-[11px] uppercase text-den-muted transition-colors hover:text-den-accent-soft"
      >
        Back to log in
      </button>
    </NewPasswordForm>
  );
}
