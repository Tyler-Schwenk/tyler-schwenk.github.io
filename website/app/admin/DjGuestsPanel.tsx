"use client";

import Link from "next/link";
import { useState } from "react";
import { DJ_GUESTS_PATH, djProfilePath, type DjGuestAdmin } from "@/app/opium-den/djApi";
import { adminRequest, errorMessage, jsonBody, useAdminData, useAdminFetch, type AdminFetch } from "./adminApi";
import { formatDate, plural } from "./format";
import { Badge, Button, Card, FlashMessage, INPUT_CLASS, Muted, Toolbar, useFlash } from "./ui";

/**
 * Guest DJs on the DJ tab. Requests from the site's join page wait at the top: approve
 * one (pasting a fart-pi Tailscale share invite for them, if there's one ready) and their
 * login goes on, their stream password's made, and they get an email; or turn it down,
 * which deletes it. Below are the approved guests: their Tailscale invite, their login on
 * or off (off stops their stream connecting too), and a new login password for one
 * who forgot theirs. See pi/docs/services/dj-stream.md#guest-djs.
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
 * The Tailscale invite box: paste a fart-pi share invite link.
 * @param props.id - The input's id.
 * @param props.value - The link as typed.
 * @param props.onChange - Called as it's typed.
 */
function InviteInput({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <input
      id={id}
      aria-label="Tailscale invite link"
      className={INPUT_CLASS}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder="Tailscale invite link for fart-pi (Share, in the admin console)"
      inputMode="url"
      autoCapitalize="none"
    />
  );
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
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);

  const approve = async () => {
    setBusy(true);
    try {
      const updated = await guestRequest(adminFetch, `/${guest.id}/approve`, "couldn't approve them", jsonBody("POST", { tailscale_invite_url: invite }));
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
    <li className="flex flex-col gap-2 border-b border-slate-800 py-3 last:border-b-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-semibold text-slate-100">{guest.name}</span>
        <span className="font-mono text-xs text-slate-400">{guest.handle}</span>
        <span className="text-xs text-slate-500">{guest.email ?? "no email"}</span>
        <span className="text-xs text-slate-500">asked {formatDate(guest.created_at)}</span>
      </div>
      {guest.signup_note && <p className="whitespace-pre-line text-sm text-slate-300">{guest.signup_note}</p>}
      <InviteInput id={`invite-${guest.id}`} value={invite} onChange={setInvite} />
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
 * One approved guest: their page, their invite, on or off, and a password reset.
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
  const [invite, setInvite] = useState(guest.tailscale_invite_url ?? "");
  const [busy, setBusy] = useState(false);
  const inviteChanged = invite.trim() !== (guest.tailscale_invite_url ?? "");

  const update = async (body: Partial<Pick<DjGuestAdmin, "is_active" | "tailscale_invite_url">>, failure: string) => {
    setBusy(true);
    try {
      const updated = await guestRequest(adminFetch, `/${guest.id}`, failure, jsonBody("PATCH", body));
      if (updated) {
        onChange(updated);
        setInvite(updated.tailscale_invite_url ?? "");
      }
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  const toggle = () => {
    const verb = guest.is_active ? "Turn off" : "Turn on";
    const effect = guest.is_active ? " Their login and stream stop working; their sets stay up." : "";
    if (!window.confirm(`${verb} ${guest.name}?${effect}`)) return;
    update({ is_active: !guest.is_active }, `couldn't ${verb.toLowerCase()} ${guest.name}`);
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
    <li className="flex flex-col gap-2 border-b border-slate-800 py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href={djProfilePath(guest.handle)} className="font-semibold text-slate-100 underline-offset-4 hover:underline">
          {guest.name}
        </Link>
        <span className="font-mono text-xs text-slate-400">{guest.handle}</span>
        <Badge tone={guest.is_active ? "green" : "grey"}>{guest.is_active ? "on" : "off"}</Badge>
        {!guest.has_stream_password && <Badge tone="orange">no stream password</Badge>}
        {!guest.tailscale_invite_url && <Badge tone="orange">no invite</Badge>}
        <span className="text-xs text-slate-500">{guest.email ?? "no email"}</span>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <InviteInput id={`invite-${guest.id}`} value={invite} onChange={setInvite} />
        <Button
          size="sm"
          onClick={() => update({ tailscale_invite_url: invite }, "couldn't save the invite")}
          disabled={busy || !inviteChanged}
        >
          Save invite
        </Button>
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
 * The Guest DJs card on the DJ tab.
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
    ? `Guest DJs: ${plural(approved.length, "guest")}${waiting.length ? `, ${plural(waiting.length, "request")} waiting` : ""}`
    : "Guest DJs";

  return (
    <Card className="mb-4 p-3">
      <Toolbar summary={summary}>
        <Button size="sm" onClick={guests.reload}>
          Refresh
        </Button>
      </Toolbar>
      <FlashMessage flash={flash} />
      {!guests.data && <Muted>{guests.error ?? "Loading..."}</Muted>}
      {waiting.length > 0 && (
        <>
          <h3 className="text-xs font-bold uppercase tracking-wider text-orange-300">Waiting</h3>
          <ul>
            {waiting.map((guest) => (
              <RequestRow key={guest.id} guest={guest} onApproved={replace} onTurnedDown={() => drop(guest.id)} showFlash={showFlash} />
            ))}
          </ul>
        </>
      )}
      {guests.data && approved.length === 0 && <Muted>No guest djs yet.</Muted>}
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
