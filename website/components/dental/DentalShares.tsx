"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatDate } from "@/app/admin/format";
import { createShare, listShares, revokeShare, type DentalShare } from "@/app/dental/dentalApi";
import { shareLink } from "@/app/dental/dentalFormat";
import { Section } from "./DentalUi";

/** how long a new link works unless changed, in days. */
const DEFAULT_SHARE_DAYS = 30;
/** the longest a link can work; the backend refuses more. */
const MAX_SHARE_DAYS = 365;

/**
 * the admin's share links: make one for a dentist (shown and copied once, since only its
 * hash is kept), see who's used theirs, and turn any off.
 *
 * @param props.adminToken - the admin JWT.
 * @param props.onAccessDenied - called when the login's expired, to log out.
 */
export default function DentalShares({ adminToken, onAccessDenied }: { adminToken: string; onAccessDenied: (err: unknown) => boolean }) {
  const [shares, setShares] = useState<DentalShare[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [days, setDays] = useState(DEFAULT_SHARE_DAYS);
  const [newLink, setNewLink] = useState<{ label: string; url: string; copied: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = useCallback(
    (err: unknown) => {
      if (onAccessDenied(err)) return;
      setError(err instanceof Error ? err.message : "something went wrong");
    },
    [onAccessDenied]
  );

  const reload = useCallback(() => listShares(adminToken).then(setShares, fail), [adminToken, fail]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await createShare(adminToken, label.trim(), days);
      const url = shareLink(window.location.origin, created.token);
      const copied = await copyText(url);
      setNewLink({ label: created.label, url, copied });
      setLabel("");
      await reload();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (share: DentalShare) => {
    if (!window.confirm(`Turn off the link for ${share.label}? It stops working straight away.`)) return;
    try {
      await revokeShare(adminToken, share.id);
      await reload();
    } catch (err) {
      fail(err);
    }
  };

  return (
    <Section title="Share links" className="print:hidden">
      <p className="mb-3 text-sm text-stone-600">
        Anyone with a link can read and download everything here until it expires or you turn it off. Make one per dentist.
      </p>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col text-xs font-semibold text-stone-500">
          Who it&apos;s for
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            required
            maxLength={100}
            placeholder="Dr. Qadeer's office"
            className="mt-1 rounded-lg border border-stone-300 px-3 py-2 text-base font-normal text-stone-900 focus:border-teal-600 focus:outline-none"
          />
        </label>
        <label className="flex w-28 flex-col text-xs font-semibold text-stone-500">
          Days
          <input
            type="number"
            min={1}
            max={MAX_SHARE_DAYS}
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            className="mt-1 rounded-lg border border-stone-300 px-3 py-2 text-base font-normal text-stone-900 focus:border-teal-600 focus:outline-none"
          />
        </label>
        <button type="submit" disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white hover:bg-teal-600 disabled:opacity-60">
          {busy ? "Making..." : "Make link"}
        </button>
      </form>

      {newLink && (
        <div className="mt-3 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm">
          <p className="font-semibold text-teal-900">
            Link for {newLink.label}
            {newLink.copied ? " (copied)" : ""}. It won&apos;t be shown again, so send it now:
          </p>
          <input readOnly value={newLink.url} onFocus={(event) => event.target.select()} className="mt-1 w-full rounded border border-teal-300 bg-white px-2 py-1.5 font-mono text-xs" />
        </div>
      )}
      {error && <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      <ul className="mt-4">
        {shares?.length === 0 && <li className="text-sm text-stone-500">No links yet.</li>}
        {shares?.map((share) => (
          <li key={share.id} className="flex items-center gap-3 border-t border-stone-100 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className={`font-semibold ${share.expired ? "text-stone-400 line-through" : "text-stone-900"}`}>{share.label}</p>
              <p className="text-xs text-stone-500">
                {share.expired ? "expired" : "works until"} {formatDate(share.expires_at)} -{" "}
                {share.last_used_at ? `last opened ${formatDate(share.last_used_at)}` : "not opened yet"}
              </p>
            </div>
            <button type="button" onClick={() => void revoke(share)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">
              {share.expired ? "Delete" : "Turn off"}
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/**
 * copies text to the clipboard, if the browser lets us.
 *
 * @param {string} text - what to copy.
 * @returns {Promise<boolean>} whether it worked.
 */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
