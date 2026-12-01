"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  DJ_GUEST_HANDLE_MAX_LENGTH,
  DJ_GUEST_HANDLE_MIN_LENGTH,
  DJ_GUEST_HANDLE_PATTERN,
  DJ_GUEST_NAME_MAX_LENGTH,
  DJ_GUEST_NOTE_MAX_LENGTH,
  DJ_GUEST_PASSWORD_MIN_LENGTH,
  GUEST_GUIDE_PATH,
  signUpAsGuestDj,
  type DjGuestSignup,
} from "@/app/opium-den/djApi";
import { errorMessage } from "@/app/admin/adminApi";
import { DEN_INPUT_CLASS, DenButton, DenField } from "./DenForm";

const EMPTY_SIGNUP: DjGuestSignup = { name: "", handle: "", email: "", password: "", note: "" };

/**
 * a handle suggested from the dj name while they haven't typed one: lowercase, spaces and
 * anything else turned into dashes.
 *
 * @param {string} name - the dj name.
 * @returns {string} like "dj-tracepoint".
 */
function handleFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, DJ_GUEST_HANDLE_MAX_LENGTH);
}

/**
 * what's wrong with a handle, before the backend gets it.
 *
 * @param {string} handle - the handle.
 * @returns {string | null} the problem, or null when it's fine (or still empty).
 */
function handleProblem(handle: string): string | null {
  if (!handle) return null;
  if (handle.length < DJ_GUEST_HANDLE_MIN_LENGTH)
    return `at least ${DJ_GUEST_HANDLE_MIN_LENGTH} characters.`;
  if (!DJ_GUEST_HANDLE_PATTERN.test(handle))
    return "lowercase letters, digits and dashes, no dash at either end.";
  return null;
}

/**
 * asking to be a guest dj: dj name, handle (their login, their page's address and their
 * stream's mount), email, password and a note for tyler. it waits for tyler to approve
 * it; then they get an email and can log in to their booth. see
 * pi/docs/services/dj-stream.md#guest-djs. it lives on the guest dj page (GuestEntry),
 * which puts the onboarding track above it.
 *
 * @param {object} props
 * @param {string} [props.initialHandle] - a handle to start with (from a login that didn't work).
 * @param {() => void} props.onSent - called once the request's sent.
 * @param {() => void} props.onShowLogin - switches to logging in, for anyone who's already in.
 * @returns {JSX.Element} the form, or what happens next once it's sent.
 */
export default function GuestJoinForm({
  initialHandle = "",
  onSent,
  onShowLogin,
}: {
  initialHandle?: string;
  onSent: () => void;
  onShowLogin: () => void;
}) {
  const [form, setForm] = useState<DjGuestSignup>({ ...EMPTY_SIGNUP, handle: initialHandle });
  // the handle follows the name until they type their own (or came with one)
  const [handleTouched, setHandleTouched] = useState(initialHandle !== "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const handle = handleTouched ? form.handle : handleFromName(form.name);
  const problem = handleProblem(handle);
  const passwordShort =
    form.password.length > 0 && form.password.length < DJ_GUEST_PASSWORD_MIN_LENGTH;
  const ready =
    form.name.trim() && handle && !problem && form.email.trim() && form.password && !passwordShort;

  const update = (field: keyof DjGuestSignup) => (value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await signUpAsGuestDj({
        ...form,
        name: form.name.trim(),
        handle,
        email: form.email.trim(),
        note: form.note.trim(),
      });
      setSent(true);
      onSent();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <div role="status" className="mt-8 border border-den-ink bg-den-raised p-5">
        <p className="text-lg font-semibold">Request sent.</p>
        <p className="mt-2 text-den-muted">
          Tyler gets a heads up and will approve it soon. You&apos;ll get an email at{" "}
          <span className="text-den-ink">{form.email.trim()}</span> when you&apos;re in, then log in
          with <span className="font-den-mono text-den-ink">{handle}</span> and your password.
        </p>
        <p className="mt-4 font-den-mono text-[11px] uppercase">
          <Link
            href={GUEST_GUIDE_PATH}
            className="border-b border-den-accent transition-colors hover:text-den-accent-soft"
          >
            Read the setup guide meanwhile &rarr;
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-8 flex flex-col gap-5">
      <DenField
        label="DJ name"
        htmlFor="join-name"
        hint="what the site calls you. you can change it later."
      >
        <input
          id="join-name"
          className={DEN_INPUT_CLASS}
          value={form.name}
          onChange={(event) => update("name")(event.target.value)}
          maxLength={DJ_GUEST_NAME_MAX_LENGTH}
          required
        />
      </DenField>
      <DenField
        label="Handle"
        htmlFor="join-handle"
        hint="your login, your page's address and your stream's name. lowercase, digits, dashes. this one sticks."
      >
        <input
          id="join-handle"
          className={`${DEN_INPUT_CLASS} font-den-mono`}
          value={handle}
          onChange={(event) => {
            setHandleTouched(true);
            update("handle")(event.target.value.toLowerCase());
          }}
          autoCapitalize="none"
          autoComplete="username"
          maxLength={DJ_GUEST_HANDLE_MAX_LENGTH}
          required
        />
        {problem && <p className="mt-1 text-xs text-den-accent-soft">{problem}</p>}
      </DenField>
      <DenField
        label="Email"
        htmlFor="join-email"
        hint="where the 'you're in' email goes. only tyler sees it."
      >
        <input
          id="join-email"
          type="email"
          className={DEN_INPUT_CLASS}
          value={form.email}
          onChange={(event) => update("email")(event.target.value)}
          autoComplete="email"
          required
        />
      </DenField>
      <DenField
        label="Password"
        htmlFor="join-password"
        hint={`for logging in to your booth. at least ${DJ_GUEST_PASSWORD_MIN_LENGTH} characters.`}
      >
        <input
          id="join-password"
          type="password"
          className={DEN_INPUT_CLASS}
          value={form.password}
          onChange={(event) => update("password")(event.target.value)}
          autoComplete="new-password"
          required
        />
        {passwordShort && (
          <p className="mt-1 text-xs text-den-accent-soft">
            at least {DJ_GUEST_PASSWORD_MIN_LENGTH} characters.
          </p>
        )}
      </DenField>
      <DenField
        label="A note for Tyler"
        htmlFor="join-note"
        hint="who you are, how you know him, what you play. optional."
      >
        <textarea
          id="join-note"
          className={`${DEN_INPUT_CLASS} min-h-24 resize-y`}
          value={form.note}
          onChange={(event) => update("note")(event.target.value)}
          maxLength={DJ_GUEST_NOTE_MAX_LENGTH}
        />
      </DenField>
      <div className="flex flex-wrap items-center gap-4">
        <DenButton disabled={!ready || busy}>{busy ? "Sending..." : "Ask to join"}</DenButton>
        <button
          type="button"
          onClick={onShowLogin}
          className="font-den-mono text-[11px] uppercase text-den-muted transition-colors hover:text-den-accent-soft"
        >
          Already in? Log in
        </button>
      </div>
      {error && <p className="text-sm text-den-accent-soft">{error}</p>}
    </form>
  );
}
