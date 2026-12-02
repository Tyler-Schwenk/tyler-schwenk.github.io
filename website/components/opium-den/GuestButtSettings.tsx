"use client";

import { useEffect, useRef, useState } from "react";
import { adminRequest, errorMessage, useAdminFetch } from "@/app/admin/adminApi";
import { Button, FlashMessage, useFlash } from "@/app/admin/ui";
import { DJ_GUEST_ME_PATH, DJ_STREAM_SERVER, type DjGuestMe } from "@/app/opium-den/djApi";

const STREAM_PASSWORD_PATH = `${DJ_GUEST_ME_PATH}/stream-password`;
const HIDDEN_PASSWORD = "•".repeat(16);
// how long a copy button says "Copied" before going back
const COPIED_DURATION_MS = 1_500;

/**
 * one of butt's settings: what it's called there, its value, and a copy button that says
 * "Copied" for a moment once it has. a secret one is dotted out with its own show button.
 *
 * @param {object} props
 * @param {string} props.label - butt's name for it.
 * @param {string} props.value - what goes in.
 * @param {boolean} [props.secret] - hide it until they ask.
 * @returns {JSX.Element} the row.
 */
function SettingRow({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  const [copied, setCopied] = useState<boolean | "failed">(false);
  const [revealed, setRevealed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // usually an old browser or a page without clipboard permission
      setCopied("failed");
    }
    clearTimeout(timer.current ?? undefined);
    timer.current = setTimeout(() => setCopied(false), COPIED_DURATION_MS);
  };

  return (
    <div className="flex items-center gap-2 border-b border-den-line py-2 text-sm last:border-b-0">
      <dt className="w-28 shrink-0 text-den-muted sm:w-40">{label}</dt>
      <dd className="min-w-0 flex-1 truncate font-den-mono text-den-ink">{secret && !revealed ? HIDDEN_PASSWORD : value}</dd>
      {secret && (
        <Button size="sm" variant="quiet" onClick={() => setRevealed(!revealed)} aria-pressed={revealed}>
          {revealed ? "Hide" : "Show"}
        </Button>
      )}
      <Button size="sm" variant="quiet" onClick={copy} aria-label={`Copy ${label}`} className="w-20">
        <span aria-live="polite">{copied === "failed" ? "Select it" : copied ? "Copied" : "Copy"}</span>
      </Button>
    </div>
  );
}

/**
 * making a new stream password, with a confirm step in place: a new one cuts butt off
 * until it's pasted in, so it asks first.
 *
 * @param {object} props
 * @param {boolean} props.hasPassword - whether there's one to replace.
 * @param {boolean} props.busy - one's being made.
 * @param {() => void} props.onRenew - makes it.
 * @returns {JSX.Element} the button, or the confirm.
 */
function RenewStreamPassword({ hasPassword, busy, onRenew }: { hasPassword: boolean; busy: boolean; onRenew: () => void }) {
  const [confirming, setConfirming] = useState(false);

  if (!hasPassword) {
    return (
      <Button size="sm" variant="primary" onClick={onRenew} disabled={busy}>
        {busy ? "Making one..." : "Make a stream password"}
      </Button>
    );
  }
  if (!confirming) {
    return (
      <Button size="sm" variant="quiet" onClick={() => setConfirming(true)}>
        New stream password
      </Button>
    );
  }
  return (
    <div role="group" aria-label="Confirm a new stream password" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-den-muted">butt stops connecting until you paste the new one in.</span>
      <Button
        size="sm"
        variant="danger"
        disabled={busy}
        onClick={() => {
          onRenew();
          setConfirming(false);
        }}
      >
        {busy ? "Making one..." : "Make a new one"}
      </Button>
      <Button size="sm" variant="quiet" onClick={() => setConfirming(false)}>
        Cancel
      </Button>
    </div>
  );
}

/**
 * butt's server settings with the dj's own mount and stream password (hidden until they
 * ask, and renewable if it got out), each ready to copy.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the dj, approved.
 * @param {(me: DjGuestMe) => void} props.onChange - called with the profile after a new stream password.
 * @returns {JSX.Element} the settings.
 */
export default function GuestButtSettings({ me, onChange }: { me: DjGuestMe; onChange: (me: DjGuestMe) => void }) {
  const adminFetch = useAdminFetch();
  const [busy, setBusy] = useState(false);
  const [flash, showFlash] = useFlash();

  const renew = async () => {
    setBusy(true);
    try {
      const updated = await adminRequest<DjGuestMe>(adminFetch, STREAM_PASSWORD_PATH, "couldn't make a new stream password", {
        method: "POST",
      });
      if (updated) {
        onChange(updated);
        showFlash("success", "New stream password made. Copy it into butt's server settings.");
      }
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <div>
      {me.stream_password === null ? (
        <p>You haven&apos;t got a stream password yet. Make one to see your settings.</p>
      ) : (
        <dl>
          <SettingRow label="Type" value="Icecast" />
          <SettingRow label="Address" value={DJ_STREAM_SERVER.host} />
          <SettingRow label="Port" value={String(DJ_STREAM_SERVER.port)} />
          <SettingRow label="Password" value={me.stream_password} secret />
          <SettingRow label="Icecast mountpoint" value={me.mount} />
          <SettingRow label="Icecast user" value={DJ_STREAM_SERVER.user} />
        </dl>
      )}
      <div className="mt-3">
        <RenewStreamPassword hasPassword={me.stream_password !== null} busy={busy} onRenew={renew} />
      </div>
      <p className="mt-3 text-xs text-den-faint">The stream password is only for butt, not your login.</p>
      <FlashMessage flash={flash} />
    </div>
  );
}
