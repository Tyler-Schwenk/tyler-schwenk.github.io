"use client";

import Link from "next/link";
import { useState } from "react";
import { adminRequest, errorMessage, useAdminFetch } from "@/app/admin/adminApi";
import { Button, Card, FlashMessage, useFlash } from "@/app/admin/ui";
import { DJ_GUESTS_PATH, DJ_STREAM_SERVER, BOOTH_GUIDE_PATH, type DjGuestMe } from "@/app/opium-den/djApi";

const STREAM_PASSWORD_PATH = `${DJ_GUESTS_PATH}/me/stream-password`;
const HIDDEN_PASSWORD = "•".repeat(16);

/**
 * one of butt's settings: what it's called there, its value, and a copy button.
 *
 * @param {object} props
 * @param {string} props.label - butt's name for it.
 * @param {string} props.value - what goes in.
 * @param {string} [props.shown] - what to show instead of the value (the hidden password).
 * @param {(text: string) => void} props.onCopy - copies the value.
 * @returns {JSX.Element} the row.
 */
function SettingRow({
  label,
  value,
  shown,
  onCopy,
}: {
  label: string;
  value: string;
  shown?: string;
  onCopy: (text: string) => void;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-den-line py-2 text-sm last:border-b-0">
      <dt className="w-28 shrink-0 text-den-muted sm:w-40">{label}</dt>
      <dd className="min-w-0 flex-1 truncate font-den-mono text-den-ink">{shown ?? value}</dd>
      <Button size="sm" variant="quiet" onClick={() => onCopy(value)}>
        Copy
      </Button>
    </div>
  );
}

/**
 * tyler's stream, in place of the setup: his butt sends to /live with icecast's own
 * password, so there's no invite, mount or stream password here to hand out.
 *
 * @returns {JSX.Element} the card.
 */
function AdminStreamCard() {
  return (
    <Card className="mb-4 p-3 text-sm">
      <h2 className="font-semibold text-den-ink">Your stream</h2>
      <p className="mt-1 text-den-muted">
        You stream to <span className="font-den-mono text-den-ink">/live</span> with icecast&apos;s own password (in{" "}
        <span className="font-den-mono text-den-ink">pi/services/dj-stream/.env</span>), so there&apos;s nothing to set up here.
        Whatever plays on /live is yours.
      </p>
    </Card>
  );
}

/**
 * what a dj needs to get streaming: the shared tailscale invite to fart-pi, and butt's
 * server settings with their own mount and stream password (hidden until they ask, and
 * renewable if it got out). the setup guide (/opium-den/live/booth/guide) explains the
 * rest. tyler gets AdminStreamCard instead. see pi/docs/services/dj-stream.md#djs.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the guest.
 * @param {(me: DjGuestMe) => void} props.onChange - called with the profile after a new stream password.
 * @returns {JSX.Element} the card.
 */
export default function GuestStreamCard({ me, onChange }: { me: DjGuestMe; onChange: (me: DjGuestMe) => void }) {
  const adminFetch = useAdminFetch();
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, showFlash] = useFlash();

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showFlash("success", "Copied.");
    } catch {
      showFlash("error", "couldn't copy -- select it and copy by hand");
    }
  };

  if (me.is_admin_dj) return <AdminStreamCard />;

  const renew = async () => {
    if (!window.confirm("Make a new stream password? butt stops connecting until you put the new one in.")) return;
    setBusy(true);
    try {
      const updated = await adminRequest<DjGuestMe>(adminFetch, STREAM_PASSWORD_PATH, "couldn't make a new stream password", {
        method: "POST",
      });
      if (updated) {
        onChange(updated);
        setRevealed(true);
        showFlash("success", "New stream password made. Put it in butt.");
      }
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <Card className="mb-4 flex flex-col gap-4 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-den-ink">Your stream</h2>
        <Link href={BOOTH_GUIDE_PATH} className="text-xs text-den-muted underline hover:text-den-accent-soft">
          Setup guide
        </Link>
      </div>

      <div className="text-sm">
        <p className="font-semibold text-den-ink">1. Tailscale</p>
        {me.tailscale_invite_url ? (
          <p className="mt-1 text-den-muted">
            Install Tailscale on your DJ laptop, then{" "}
            <a href={me.tailscale_invite_url} target="_blank" rel="noopener noreferrer" className="text-den-accent-soft underline">
              accept the invite to the den&apos;s server
            </a>
            . Once accepted, fart-pi shows in your Tailscale.
          </p>
        ) : (
          <p className="mt-1 text-den-muted">
            The invite to the den&apos;s server isn&apos;t set up yet; Tyler&apos;s on it, and it shows up here once it
            is. Meanwhile, install Tailscale on your DJ laptop.
          </p>
        )}
      </div>

      <div className="text-sm">
        <p className="font-semibold text-den-ink">2. butt&apos;s server settings</p>
        {me.stream_password === null ? (
          <p className="mt-1 text-den-muted">You haven&apos;t got a stream password yet. Make one below.</p>
        ) : (
          <dl className="mt-1">
            <SettingRow label="Type" value="Icecast" onCopy={copy} />
            <SettingRow label="Address" value={DJ_STREAM_SERVER.host} onCopy={copy} />
            <SettingRow label="Port" value={String(DJ_STREAM_SERVER.port)} onCopy={copy} />
            <SettingRow
              label="Password"
              value={me.stream_password}
              shown={revealed ? undefined : HIDDEN_PASSWORD}
              onCopy={copy}
            />
            <SettingRow label="Icecast mountpoint" value={me.mount} onCopy={copy} />
            <SettingRow label="Icecast user" value={DJ_STREAM_SERVER.user} onCopy={copy} />
          </dl>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {me.stream_password !== null && (
            <Button size="sm" onClick={() => setRevealed(!revealed)}>
              {revealed ? "Hide password" : "Show password"}
            </Button>
          )}
          <Button size="sm" variant="quiet" onClick={renew} disabled={busy}>
            {busy ? "Working..." : me.stream_password === null ? "Make a stream password" : "New stream password"}
          </Button>
        </div>
        <p className="mt-2 text-xs text-den-faint">
          The stream password is only for butt, not your login. Audio, codec and auto start settings are in the guide.
        </p>
      </div>
      <FlashMessage flash={flash} />
    </Card>
  );
}
