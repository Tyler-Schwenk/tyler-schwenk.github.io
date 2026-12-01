"use client";

import { useId, useState, type FormEvent } from "react";
import { DJ_ALERT_EMAIL_MAX_LENGTH, fetchDjProfiles, signUpForDjAlerts, type DjGuest } from "@/app/opium-den/djApi";
import { usePoll } from "@/lib/usePoll";
import { BellIcon } from "./playerIcons";

// 16px text on phones: ios zooms the whole page into any input smaller than that
const EMAIL_INPUT_CLASS =
  "min-w-0 flex-1 border border-den-ink bg-den-raised px-3 py-2 text-base text-den-ink placeholder:text-den-faint focus:border-den-accent focus:outline-none sm:text-sm";
const DJ_SELECT_CLASS =
  "min-w-0 flex-1 border border-den-ink bg-den-raised px-2 py-1.5 text-base text-den-ink focus:border-den-accent focus:outline-none sm:flex-none sm:text-sm";
// the dj list only changes when tyler approves someone, so once in a while is plenty
const DJ_LIST_POLL_INTERVAL_MS = 300000;
// the select's value for every dj (a dj's is their id)
const ALL_DJS = "all";

/**
 * the djs to offer, the one in context (on air, say) first, then the rest by name.
 *
 * @param {DjGuest[]} djs - every dj on the site, by name.
 * @param {number | null | undefined} firstId - the dj to put first, if any.
 * @returns {DjGuest[]} the djs in order.
 */
function orderDjs(djs: DjGuest[], firstId: number | null | undefined): DjGuest[] {
  const first = djs.filter((dj) => dj.id === firstId);
  return [...first, ...djs.filter((dj) => dj.id !== firstId)];
}

/**
 * who the email's for: every dj (the default), or only one of them.
 *
 * @param {object} props
 * @param {string} props.value - ALL_DJS, or a dj's id.
 * @param {(value: string) => void} props.onChange - called with the new choice.
 * @param {number | null} [props.firstDjId] - the dj to list first (whoever's on air).
 * @returns {JSX.Element} the choice.
 */
function DjChoice({
  value,
  onChange,
  firstDjId,
}: {
  value: string;
  onChange: (value: string) => void;
  firstDjId?: number | null;
}) {
  const id = useId();
  const { data: djs } = usePoll(fetchDjProfiles, DJ_LIST_POLL_INTERVAL_MS);
  return (
    <div className="mt-2 flex items-center gap-2 font-den-mono text-[11px] text-den-muted">
      <label htmlFor={id} className="shrink-0 whitespace-nowrap">
        email me when
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={DJ_SELECT_CLASS}>
        <option value={ALL_DJS}>any DJ goes live</option>
        {orderDjs(djs ?? [], firstDjId).map((dj) => (
          <option key={dj.id} value={String(dj.id)}>
            only {dj.name} goes live
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * the live alerts signup: an email box that puts the address on the list straight away,
 * with who it's for: any dj going live (the default), or only one of them. once it's in,
 * the form turns into "you're on the list", with a nudge to check spam when the first
 * one comes. starts as a small bell and mono link with a red underline that opens it,
 * unless `startOpen`, so it stays out of the way on busy pages. `prominent` makes that
 * link a big ink pill instead, for when signing up is the main thing to do, like the live
 * monitor off air.
 *
 * @param {object} props
 * @param {boolean} [props.startOpen] - show the form straight away instead of the link.
 * @param {boolean} [props.prominent] - the link's a big pill button with a bell, "get notified when we go live".
 * @param {number | null} [props.djId] - the dj in context (whoever's on air), listed first in who it's for.
 * @param {string} [props.className] - extra classes for the outer element.
 * @returns {JSX.Element} the signup.
 */
export default function AlertSignup({
  startOpen = false,
  prominent = false,
  djId,
  className = "",
}: {
  startOpen?: boolean;
  prominent?: boolean;
  djId?: number | null;
  className?: string;
}) {
  const emailId = useId();
  const [open, setOpen] = useState(startOpen);
  const [email, setEmail] = useState("");
  const [forWhom, setForWhom] = useState(ALL_DJS);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!address || sending) return;
    setSending(true);
    try {
      await signUpForDjAlerts(address, forWhom === ALL_DJS ? null : Number(forWhom));
      setSentTo(address);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  if (!open && prominent) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-2.5 rounded-full bg-den-ink px-6 py-3 text-base font-semibold text-den-bg transition hover:bg-den-accent active:scale-95 ${className}`}
      >
        <BellIcon className="h-5 w-5 shrink-0" />
        Get notified when we go live
      </button>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 font-den-mono text-[11px] uppercase transition-colors hover:text-den-accent-soft ${className}`}
      >
        <BellIcon className="h-3.5 w-3.5 shrink-0 text-den-accent" />
        <span className="border-b border-den-accent">Get an email when we go live</span>
      </button>
    );
  }

  if (sentTo) {
    return (
      <div role="status" className={`text-sm text-den-muted ${className}`}>
        <p>
          You&apos;re on the list. <span className="text-den-ink">{sentTo}</span> gets an email next time{" "}
          {forWhom === ALL_DJS ? "any of us goes" : "they go"} live.
        </p>
        {/* a new sender linking to a personal site tends to get flagged the first time */}
        <p className="mt-1 text-den-accent-soft">
          If it lands in spam, mark it not spam and the rest will come through.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className={className}>
      <label htmlFor={emailId} className="block text-sm font-semibold">
        Get an email when we go live
      </label>
      <p className="mt-0.5 font-den-mono text-[11px] text-den-muted">
        only when we&apos;re live, and every email has an unsubscribe link.
      </p>
      <div className="mt-2 flex gap-2">
        <input
          id={emailId}
          type="email"
          required
          autoFocus={!startOpen}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          maxLength={DJ_ALERT_EMAIL_MAX_LENGTH}
          className={EMAIL_INPUT_CLASS}
        />
        <button
          type="submit"
          disabled={!email.trim() || sending}
          className="min-h-10 shrink-0 bg-den-ink px-4 text-sm font-medium text-den-bg transition hover:bg-den-accent disabled:opacity-40"
        >
          {sending ? "Sending..." : "Sign up"}
        </button>
      </div>
      <DjChoice value={forWhom} onChange={setForWhom} firstDjId={djId} />
      {error && <p className="mt-1.5 text-xs text-den-accent-soft">{error}</p>}
    </form>
  );
}
