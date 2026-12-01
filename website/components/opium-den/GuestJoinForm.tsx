"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import {
  DJ_GUEST_HANDLE_MAX_LENGTH,
  DJ_GUEST_HANDLE_MIN_LENGTH,
  DJ_GUEST_HANDLE_PATTERN,
  DJ_GUEST_NAME_MAX_LENGTH,
  DJ_GUEST_NOTE_MAX_LENGTH,
  DJ_GUEST_PASSWORD_MIN_LENGTH,
  BOOTH_GUIDE_PATH,
  djProfilePath,
  signUpAsGuestDj,
  type DjGuestSignup,
} from "@/app/opium-den/djApi";
import { errorMessage } from "@/app/admin/adminApi";
import { ApiError, HTTP_CONFLICT } from "@/lib/http";
import { SITE_URL } from "@/lib/siteMetadata";
import {
  CharCount,
  DEN_INPUT_CLASS,
  DEN_LINK_CLASS,
  DenButton,
  DenField,
  PasswordInput,
  fieldErrorProps,
} from "./DenForm";

const EMPTY_SIGNUP: DjGuestSignup = { name: "", handle: "", email: "", password: "", note: "" };
// close enough for a hint: the backend's EmailStr is the real check
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** the fields that can be wrong, in the order they're on the form (the first wrong one gets focus). */
const CHECKED_FIELDS = ["name", "handle", "email", "password"] as const;
type CheckedField = (typeof CHECKED_FIELDS)[number];
type FieldErrors = Partial<Record<CheckedField, string>>;

const FIELD_IDS: Record<CheckedField, string> = {
  name: "join-name",
  handle: "join-handle",
  email: "join-email",
  password: "join-password",
};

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
 * what's wrong with a handle's shape, before the backend gets it.
 *
 * @param {string} handle - the handle.
 * @returns {string | null} the problem, or null when it's fine (or still empty).
 */
function handleProblem(handle: string): string | null {
  if (!handle) return null;
  if (handle.length < DJ_GUEST_HANDLE_MIN_LENGTH) return `At least ${DJ_GUEST_HANDLE_MIN_LENGTH} characters.`;
  if (!DJ_GUEST_HANDLE_PATTERN.test(handle)) return "Lowercase letters, digits and dashes, no dash at either end.";
  return null;
}

/**
 * everything wrong with the form, field by field.
 *
 * @param {DjGuestSignup} form - what's typed.
 * @param {string} handle - the handle in use (typed, or worked out from the name).
 * @returns {FieldErrors} each wrong field's message; empty when it's ready to send.
 */
function validate(form: DjGuestSignup, handle: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.name.trim()) errors.name = "Pick a DJ name.";
  const badHandle = handle ? handleProblem(handle) : "Pick a handle.";
  if (badHandle) errors.handle = badHandle;
  if (!EMAIL_PATTERN.test(form.email.trim())) errors.email = "That doesn't look like an email address.";
  if (form.password.length < DJ_GUEST_PASSWORD_MIN_LENGTH)
    errors.password = `At least ${DJ_GUEST_PASSWORD_MIN_LENGTH} characters.`;
  return errors;
}

/**
 * what to show once the request's in: what happens next, and the way back to logging in.
 *
 * @param {object} props
 * @param {string} props.email - where the "you're in" email goes.
 * @param {string} props.handle - what they'll log in with.
 * @param {() => void} props.onShowLogin - switches to logging in.
 * @returns {JSX.Element} the panel.
 */
function SentPanel({ email, handle, onShowLogin }: { email: string; handle: string; onShowLogin: () => void }) {
  return (
    <div role="status" className="border border-den-ink bg-den-raised p-5">
      <p className="text-lg font-semibold">Request sent.</p>
      <p className="mt-2 text-den-muted">
        Tyler gets a heads up and will let you in soon. You&apos;ll get an email at{" "}
        <span className="text-den-ink">{email}</span> when you&apos;re in, then log in with{" "}
        <span className="font-den-mono text-den-ink">{handle}</span> and your password.
      </p>
      <p className="mt-2 text-den-muted">
        Getting your sound into butt doesn&apos;t need to wait for that; the guide&apos;s second step shows how.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 font-den-mono text-[11px] uppercase">
        <Link href={BOOTH_GUIDE_PATH} className={DEN_LINK_CLASS}>
          Read the setup guide &rarr;
        </Link>
        <button type="button" onClick={onShowLogin} className="text-den-muted transition-colors hover:text-den-accent-soft">
          Back to log in
        </button>
      </div>
    </div>
  );
}

/**
 * asking to be a dj: dj name, handle (their login, their page's address and their
 * stream's mount), email, password and a note for tyler. fields are checked as each one's
 * left and all at once on send, which jumps to the first wrong one; the button never sits
 * greyed out without saying why. a taken handle comes back on the handle. it waits for
 * tyler to approve it; then they get an email and can log in to their booth. see
 * pi/docs/services/dj-stream.md#djs. it lives in the booth's way in (GuestEntry).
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
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<DjGuestSignup>({ ...EMPTY_SIGNUP, handle: initialHandle });
  // the handle follows the name until they type their own (or came with one)
  const [handleTouched, setHandleTouched] = useState(initialHandle !== "");
  // fields they've left, so errors don't shout at something they haven't finished typing
  const [visited, setVisited] = useState<Set<CheckedField>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [takenHandle, setTakenHandle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const handle = handleTouched ? form.handle : handleFromName(form.name);
  const errors = validate(form, handle);
  if (takenHandle !== null && takenHandle === handle) errors.handle = `${handle} is taken. Pick another handle.`;

  /**
   * a field's error, once it's worth showing: after they've left it or tried to send. the
   * handle's shape is checked as they type, since it has rules nobody guesses.
   */
  const shownError = (field: CheckedField): string | null => {
    const live = field === "handle" && handle !== "" && errors.handle;
    if (!submitted && !visited.has(field) && !live) return null;
    return errors[field] ?? null;
  };
  const visit = (field: CheckedField) => () => setVisited((current) => new Set(current).add(field));
  const update = (field: keyof DjGuestSignup) => (value: string) => setForm((current) => ({ ...current, [field]: value }));
  const focusField = (field: CheckedField) => formRef.current?.querySelector<HTMLElement>(`#${FIELD_IDS[field]}`)?.focus();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    const firstWrong = CHECKED_FIELDS.find((field) => errors[field]);
    if (firstWrong) {
      focusField(firstWrong);
      return;
    }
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
      if (err instanceof ApiError && err.status === HTTP_CONFLICT) {
        setTakenHandle(handle);
        focusField("handle");
      } else {
        setError(errorMessage(err));
      }
    }
    setBusy(false);
  };

  if (sent) return <SentPanel email={form.email.trim()} handle={handle} onShowLogin={onShowLogin} />;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-5">
      <DenField label="DJ name" htmlFor={FIELD_IDS.name} hint="What the site calls you. You can change it later." error={shownError("name")}>
        <input
          id={FIELD_IDS.name}
          className={DEN_INPUT_CLASS}
          value={form.name}
          onChange={(event) => update("name")(event.target.value)}
          onBlur={visit("name")}
          maxLength={DJ_GUEST_NAME_MAX_LENGTH}
          autoComplete="nickname"
          required
          {...fieldErrorProps(FIELD_IDS.name, shownError("name"))}
        />
      </DenField>
      <DenField
        label="Handle"
        htmlFor={FIELD_IDS.handle}
        hint="Your login and your page's address. It can't change later."
        error={shownError("handle")}
      >
        <input
          id={FIELD_IDS.handle}
          className={`${DEN_INPUT_CLASS} font-den-mono`}
          value={handle}
          onChange={(event) => {
            setHandleTouched(true);
            update("handle")(event.target.value.toLowerCase());
          }}
          onBlur={visit("handle")}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
          maxLength={DJ_GUEST_HANDLE_MAX_LENGTH}
          required
          {...fieldErrorProps(FIELD_IDS.handle, shownError("handle"))}
        />
        {handle && !errors.handle && (
          <p className="mt-1 truncate font-den-mono text-[11px] text-den-faint">
            {SITE_URL.replace(/^https?:\/\//, "")}
            {djProfilePath(handle)}
          </p>
        )}
      </DenField>
      <DenField label="Email" htmlFor={FIELD_IDS.email} hint="Where your 'you're in' email goes. Only Tyler sees it." error={shownError("email")}>
        <input
          id={FIELD_IDS.email}
          type="email"
          className={DEN_INPUT_CLASS}
          value={form.email}
          onChange={(event) => update("email")(event.target.value)}
          onBlur={visit("email")}
          autoComplete="email"
          autoCapitalize="none"
          required
          {...fieldErrorProps(FIELD_IDS.email, shownError("email"))}
        />
      </DenField>
      <DenField
        label="Password"
        htmlFor={FIELD_IDS.password}
        hint={`For logging in to your booth. At least ${DJ_GUEST_PASSWORD_MIN_LENGTH} characters.`}
        error={shownError("password")}
      >
        <PasswordInput
          id={FIELD_IDS.password}
          value={form.password}
          onChange={(event) => update("password")(event.target.value)}
          onBlur={visit("password")}
          autoComplete="new-password"
          required
          {...fieldErrorProps(FIELD_IDS.password, shownError("password"))}
        />
      </DenField>
      <DenField
        label="A note for Tyler"
        htmlFor="join-note"
        hint="Who you are, how you know him, what you play."
        optional
        aside={<CharCount length={form.note.length} max={DJ_GUEST_NOTE_MAX_LENGTH} />}
      >
        <textarea
          id="join-note"
          className={`${DEN_INPUT_CLASS} min-h-24 resize-y`}
          value={form.note}
          onChange={(event) => update("note")(event.target.value)}
          maxLength={DJ_GUEST_NOTE_MAX_LENGTH}
        />
      </DenField>
      {error && (
        <p role="alert" className="text-sm text-den-accent-soft">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <DenButton disabled={busy}>{busy ? "Sending..." : "Ask to join"}</DenButton>
        <button
          type="button"
          onClick={onShowLogin}
          className="font-den-mono text-[11px] uppercase text-den-muted transition-colors hover:text-den-accent-soft"
        >
          Already in? Log in
        </button>
      </div>
    </form>
  );
}
