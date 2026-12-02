"use client";

import Link from "next/link";
import { useState } from "react";
import { DJ_GUESTS_PATH, djProfilePath, type DjGuestAdmin } from "@/app/opium-den/djApi";
import { adminRequest, errorMessage, jsonBody, useAdminData, useAdminFetch, type AdminFetch } from "./adminApi";
import { formatDate, plural } from "./format";
import { Badge, Button, Card, FlashMessage, Muted, Toolbar, useFlash } from "./ui";

/**
 * Guest DJs on the DJ admin page. Requests from the site's guest dj page wait at the top:
 * approve one and they're on, their stream password's made, and they get an
 * email with the shared Tailscale invite (until then they can only fill in their profile); or turn it down, which deletes it. Below are the
 * approved guests: their login on or off (off stops their stream connecting too), and a
 * new login password for one who forgot theirs. The invite is one reusable link for
 * everyone, set in the backend's .env (DJ_GUEST_TAILSCALE_INVITE_URL). See
 * pi/docs/services/dj-stream.md#guest-djs.
 */

/**
 * Sends one of this panel's requests and hands back the guest it answers with.
 * @param adminFetch - The admin's fetch.
 * @param path - Path under /dj/guests, like "/3/approve".
 * @param failure - What failed, for the error.
 * @param init - The method and body.
 * @returns The updated guest, or null for an empty answer.
 */
function guestRequest(adminFetch: AdminFetch, path: string, failure: string, init: RequestInit): Promise<DjGuestAdmin | null> {
  return adminRequest<DjGuestAdmin>(adminFetch, `${DJ_GUESTS_PATH}${path}`, failure, init);
}

/**
 * One waiting request: who, their note, and approve or turn down.
 * @param props.guest - The request.
 * @param props.onApproved - Called with the guest once approved.
 * @param props.onTurnedDown - Called once it's deleted.
 * @param props.showFlash - Shows what happened.
 */
function RequestRow({
  guest,
  onApproved,
  onTurnedDown,
  showFlash,
}: {
  guest: DjGuestAdmin;
  onApproved: (guest: DjGuestAdmin) => void;
  onTurnedDown: () => void;
  showFlash: (kind: "success" | "error", text: string) => void;
}) {
  const adminFetch = useAdminFetch();
  const [busy, setBusy] = useState(false);

  const approve = async () => {
    setBusy(true);
    try {
      const updated = await guestRequest(adminFetch, `/${guest.id}/approve`, "couldn't approve them", { method: "POST" });
      if (updated) onApproved(updated);
      showFlash("success", `${guest.name} is in. They get an email if mail's set up and they gave an address.`);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  const turnDown = async () => {
    if (!window.confirm(`Turn down ${guest.name}'s request? It's deleted and their handle's free again.`)) return;
    setBusy(true);
    try {
      await guestRequest(adminFetch, `/${guest.id}`, "couldn't turn it down", { method: "DELETE" });
      onTurnedDown();
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <li className="flex flex-col gap-2 border-b border-den-line py-3 last:border-b-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-semibold text-den-ink">{guest.name}</span>
        <span className="font-den-mono text-xs text-den-muted">{guest.handle}</span>
        <span className="text-xs text-den-faint">{guest.email ?? "no email"}</span>
        <span className="text-xs text-den-faint">asked {formatDate(guest.created_at)}</span>
      </div>
      {guest.signup_note && <p className="whitespace-pre-line text-sm text-den-muted">{guest.signup_note}</p>}
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={approve} disabled={busy}>
          Approve
        </Button>
        <Button size="sm" variant="danger" onClick={turnDown} disabled={busy}>
          Turn down
        </Button>
      </div>
    </li>
  );
}

/**
 * One approved guest: their page, on or off, and a password reset.
 * @param props.guest - The guest.
 * @param props.onChange - Called with the guest after a change.
 * @param props.showFlash - Shows what happened.
 */
function GuestRow({
  guest,
  onChange,
  showFlash,
}: {
  guest: DjGuestAdmin;
  onChange: (guest: DjGuestAdmin) => void;
  showFlash: (kind: "success" | "error", text: string) => void;
}) {
  const adminFetch = useAdminFetch();
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    const verb = guest.is_active ? "Turn off" : "Turn on";
    const effect = guest.is_active ? " Their login and stream stop working; their sets stay up." : "";
    if (!window.confirm(`${verb} ${guest.name}?${effect}`)) return;
    setBusy(true);
    try {
      const updated = await guestRequest(
        adminFetch,
        `/${guest.id}`,
        `couldn't ${verb.toLowerCase()} ${guest.name}`,
        jsonBody("PATCH", { is_active: !guest.is_active })
      );
      if (updated) onChange(updated);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  const resetPassword = async () => {
    if (!window.confirm(`Give ${guest.name} a new login password? Their old one stops working.`)) return;
    setBusy(true);
    try {
      const result = await adminRequest<{ password: string }>(
        adminFetch,
        `${DJ_GUESTS_PATH}/${guest.id}/password`,
        "couldn't reset their password",
        { method: "POST" }
      );
      if (result) showFlash("success", `${guest.name}'s new login password: ${result.password} (send it to them, it isn't shown again)`);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <li className="flex flex-col gap-2 border-b border-den-line py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href={djProfilePath(guest.handle)} className="font-semibold text-den-ink underline-offset-4 hover:underline">
          {guest.name}
        </Link>
        <span className="font-den-mono text-xs text-den-muted">{guest.handle}</span>
        <Badge tone={guest.is_active ? "green" : "grey"}>{guest.is_active ? "on" : "off"}</Badge>
        {!guest.has_stream_password && <Badge tone="orange">no stream password</Badge>}
        <span className="text-xs text-den-faint">{guest.email ?? "no email"}</span>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant={guest.is_active ? "danger" : "ghost"} onClick={toggle} disabled={busy}>
          {guest.is_active ? "Turn off" : "Turn on"}
        </Button>
        <Button size="sm" variant="quiet" onClick={resetPassword} disabled={busy}>
          Reset password
        </Button>
      </div>
    </li>
  );
}

/**
 * The Guest DJs card on the DJ admin page.
 */
export default function DjGuestsPanel() {
  const guests = useAdminData<DjGuestAdmin[]>(DJ_GUESTS_PATH, "couldn't load the guest djs");
  const [flash, showFlash] = useFlash();
  const waiting = guests.data?.filter((guest) => guest.approved_at === null) ?? [];
  const approved = guests.data?.filter((guest) => guest.approved_at !== null) ?? [];
  const replace = (updated: DjGuestAdmin) =>
    guests.setData((current) => current?.map((guest) => (guest.id === updated.id ? updated : guest)) ?? null);
  const drop = (id: number) => guests.setData((current) => current?.filter((guest) => guest.id !== id) ?? null);
  const summary = guests.data
    ? `DJs: ${plural(approved.length, "dj")}${waiting.length ? `, ${plural(waiting.length, "request")} waiting` : ""}`
    : "DJs";

  return (
    <Card className="mb-4 p-3">
      <Toolbar summary={summary}>
        <Button size="sm" onClick={guests.reload}>
          Refresh
        </Button>
      </Toolbar>
      <FlashMessage flash={flash} />
      {!guests.data && <Muted>{guests.error ?? "Loading..."}</Muted>}
      {approved.length > 0 && approved[0].tailscale_invite_url === null && (
        <p className="mb-2 border border-den-accent p-2 text-xs text-den-accent-soft">
          No Tailscale invite set, so approved djs can&apos;t reach the stream yet. In the Tailscale console, share
          fart-pi with a reusable invite link and put it in the backend&apos;s .env as DJ_GUEST_TAILSCALE_INVITE_URL.
        </p>
      )}
      {waiting.length > 0 && (
        <>
          <h3 className="text-xs font-bold uppercase tracking-wider text-den-accent-soft">Waiting</h3>
          <ul>
            {waiting.map((guest) => (
              <RequestRow key={guest.id} guest={guest} onApproved={replace} onTurnedDown={() => drop(guest.id)} showFlash={showFlash} />
            ))}
          </ul>
        </>
      )}
      {guests.data && approved.length === 0 && <Muted>No djs yet.</Muted>}
      {approved.length > 0 && (
        <ul>
          {approved.map((guest) => (
            <GuestRow key={guest.id} guest={guest} onChange={replace} showFlash={showFlash} />
          ))}
        </ul>
      )}
    </Card>
  );
}
