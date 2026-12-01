"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { adminRequest, errorMessage, jsonBody, useAdminFetch } from "@/app/admin/adminApi";
import { Button, Card, DropZone, Field, FlashMessage, useFlash, useInputClass } from "@/app/admin/ui";
import {
  DJ_GUEST_BIO_MAX_LENGTH,
  DJ_GUEST_LINK_LABEL_MAX_LENGTH,
  DJ_GUEST_LINK_URL_MAX_LENGTH,
  DJ_GUEST_MAX_LINKS,
  DJ_GUEST_NAME_MAX_LENGTH,
  DJ_GUESTS_PATH,
  djGuestPhotoUrl,
  djProfilePath,
  type DjGuestLink,
  type DjGuestMe,
} from "@/app/opium-den/djApi";
import { CharCount } from "./DenForm";

const ME_PATH = `${DJ_GUESTS_PATH}/me`;
const PHOTO_PATH = `${ME_PATH}/photo`;
const EMPTY_LINK: DjGuestLink = { label: "", url: "" };

/** what the profile form edits, as typed. */
type ProfileDraft = { name: string; bio: string; links: DjGuestLink[] };

/**
 * the form's starting point: the saved profile, blanks for what isn't set.
 *
 * @param {DjGuestMe} me - the saved profile.
 * @returns {ProfileDraft} the draft.
 */
function draftFrom(me: DjGuestMe): ProfileDraft {
  return { name: me.name, bio: me.bio ?? "", links: me.links };
}

/**
 * a short name for a link nobody labelled: its site, like "soundcloud.com".
 *
 * @param {string} url - the address as typed, with or without https://.
 * @returns {string} the site's name, or the address itself if it won't parse.
 */
function labelFromUrl(url: string): string {
  try {
    const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    return new URL(withScheme).hostname.replace(/^www\./, "").slice(0, DJ_GUEST_LINK_LABEL_MAX_LENGTH);
  } catch {
    return url.slice(0, DJ_GUEST_LINK_LABEL_MAX_LENGTH);
  }
}

/**
 * the draft as the backend wants it: trimmed, empty link rows left out, and a link
 * without a label named after its site (the backend won't take a blank one). the email
 * isn't here: it's private, so it's on the account tab.
 *
 * @param {ProfileDraft} draft - the form.
 * @returns {object} the PATCH body.
 */
function draftBody(draft: ProfileDraft) {
  const links = draft.links
    .map((link) => ({ label: link.label.trim(), url: link.url.trim() }))
    .filter((link) => link.url || link.label)
    .map((link) => ({ ...link, label: link.label || labelFromUrl(link.url) }));
  return { name: draft.name.trim(), bio: draft.bio.trim(), links };
}

/**
 * what's stopping the draft from saving, if anything.
 *
 * @param {ProfileDraft} draft - the form.
 * @returns {string | null} the problem, or null when it can go.
 */
function draftProblem(draft: ProfileDraft): string | null {
  if (!draft.name.trim()) return "Your DJ name can't be empty.";
  if (draft.links.some((link) => link.label.trim() && !link.url.trim()))
    return "A link's missing its address. Paste one in, or remove that row.";
  return null;
}

/**
 * asks the browser to check before the tab's closed or reloaded while there's something
 * unsaved. in-site links don't go through this; the booth keeps its tabs mounted instead.
 *
 * @param {boolean} dirty - whether there are unsaved changes.
 */
function useWarnBeforeLeaving(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}

/**
 * the dj's photo: a preview, a picker to add or replace it, and remove. it saves as soon
 * as it's picked, unlike the rest of the card. it shows on their page, and stands in for
 * a cover on their sets without one.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the dj's profile.
 * @param {(me: DjGuestMe) => void} props.onChange - called with the profile after an upload or removal.
 * @returns {JSX.Element} the photo controls.
 */
function ProfilePhoto({ me, onChange }: { me: DjGuestMe; onChange: (me: DjGuestMe) => void }) {
  const adminFetch = useAdminFetch();
  const [busy, setBusy] = useState(false);
  const [flash, showFlash] = useFlash();

  const send = async (failure: string, init: RequestInit) => {
    setBusy(true);
    try {
      const updated = await adminRequest<DjGuestMe>(adminFetch, PHOTO_PATH, failure, init);
      if (updated) onChange(updated);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  const upload = (files: File[]) => {
    if (files.length === 0) return;
    const body = new FormData();
    body.append("file", files[0]);
    send("couldn't upload your photo", { method: "PUT", body });
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="font-den-mono text-[11px] uppercase text-den-muted">Photo</span>
      <div className="flex items-center gap-4">
        {me.photo_id === null ? (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-den-line bg-den-bg text-xs text-den-faint">
            No photo
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={djGuestPhotoUrl(me.id, me.photo_id, true)} alt="Your photo" className="h-20 w-20 shrink-0 rounded-full object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <DropZone
            label={busy ? "Uploading..." : me.photo_id === null ? "Add a photo" : "Replace your photo"}
            hint="Saves straight away. On your page, and on your sets without a cover."
            accept="image/*"
            onFiles={upload}
            disabled={busy}
          />
        </div>
      </div>
      {me.photo_id !== null && (
        <Button
          size="sm"
          variant="quiet"
          className="self-start"
          onClick={() => send("couldn't remove your photo", { method: "DELETE" })}
          disabled={busy}
        >
          Remove photo
        </Button>
      )}
      <FlashMessage flash={flash} />
    </div>
  );
}

/**
 * the links on their page: a label and an address per row, up to DJ_GUEST_MAX_LINKS.
 *
 * @param {object} props
 * @param {DjGuestLink[]} props.links - the links being edited.
 * @param {(links: DjGuestLink[]) => void} props.onChange - called with the new list.
 * @returns {JSX.Element} the editor.
 */
function LinksEditor({ links, onChange }: { links: DjGuestLink[]; onChange: (links: DjGuestLink[]) => void }) {
  const inputClass = useInputClass();
  const edit = (index: number, field: keyof DjGuestLink, value: string) =>
    onChange(links.map((link, i) => (i === index ? { ...link, [field]: value } : link)));

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-den-mono text-[11px] uppercase text-den-muted">Links</legend>
      <p className="text-xs text-den-faint">SoundCloud, Instagram, wherever people can find you. Leave the name blank to use the site&apos;s.</p>
      {links.map((link, index) => (
        <div key={index} className="flex flex-col gap-2 sm:flex-row">
          <input
            aria-label={`Link ${index + 1} name`}
            className={`${inputClass} sm:w-40`}
            value={link.label}
            onChange={(event) => edit(index, "label", event.target.value)}
            placeholder="SoundCloud"
            maxLength={DJ_GUEST_LINK_LABEL_MAX_LENGTH}
          />
          <input
            aria-label={`Link ${index + 1} address`}
            className={inputClass}
            value={link.url}
            onChange={(event) => edit(index, "url", event.target.value)}
            placeholder="soundcloud.com/you"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={DJ_GUEST_LINK_URL_MAX_LENGTH}
          />
          <Button
            size="sm"
            variant="quiet"
            aria-label={`Remove link ${index + 1}`}
            onClick={() => onChange(links.filter((_, i) => i !== index))}
          >
            Remove
          </Button>
        </div>
      ))}
      {links.length < DJ_GUEST_MAX_LINKS ? (
        <Button size="sm" className="self-start" onClick={() => onChange([...links, EMPTY_LINK])}>
          Add a link
        </Button>
      ) : (
        <p className="text-xs text-den-faint">That&apos;s the most links a page can have ({DJ_GUEST_MAX_LINKS}).</p>
      )}
    </fieldset>
  );
}

/**
 * the dj's public page, as they edit it: photo (saved as soon as it's picked), dj name,
 * the bit about them and their links (saved together). it says when there are unsaved
 * changes, offers to throw them out, and the browser asks before a reload or close loses
 * them. their email isn't here: it's private, on the account tab (GuestAccountCard).
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - their profile.
 * @param {(me: DjGuestMe) => void} props.onChange - called with the profile once a change is saved.
 * @returns {JSX.Element} the card.
 */
export default function GuestProfileCard({ me, onChange }: { me: DjGuestMe; onChange: (me: DjGuestMe) => void }) {
  const inputClass = useInputClass();
  const adminFetch = useAdminFetch();
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFrom(me));
  const [saving, setSaving] = useState(false);
  const [triedSave, setTriedSave] = useState(false);
  const [flash, showFlash] = useFlash();
  const changed = JSON.stringify(draftBody(draft)) !== JSON.stringify(draftBody(draftFrom(me)));
  const problem = draftProblem(draft);
  const update = (fields: Partial<ProfileDraft>) => setDraft((current) => ({ ...current, ...fields }));
  useWarnBeforeLeaving(changed);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTriedSave(true);
    if (!changed || problem) return;
    setSaving(true);
    try {
      const updated = await adminRequest<DjGuestMe>(adminFetch, ME_PATH, "couldn't save your page", jsonBody("PATCH", draftBody(draft)));
      if (updated) {
        onChange(updated);
        setDraft(draftFrom(updated));
        setTriedSave(false);
        showFlash("success", "Saved. It's live on your page.");
      }
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setSaving(false);
  };

  return (
    <Card className="mb-4 flex flex-col gap-5 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-semibold text-den-ink">Your page</h2>
          <p className="text-xs text-den-muted">Everything here is public.</p>
        </div>
        <Link
          href={djProfilePath(me.handle)}
          className="font-den-mono text-[11px] uppercase text-den-muted underline hover:text-den-accent-soft"
        >
          View your page &rarr;
        </Link>
      </div>
      <ProfilePhoto me={me} onChange={onChange} />
      <form onSubmit={save} className="flex flex-col gap-5 border-t border-den-line pt-5">
        <Field label="DJ name" htmlFor="guest-name">
          <input
            id="guest-name"
            className={inputClass}
            value={draft.name}
            onChange={(event) => update({ name: event.target.value })}
            maxLength={DJ_GUEST_NAME_MAX_LENGTH}
            aria-invalid={triedSave && !draft.name.trim()}
          />
        </Field>
        <Field label="About you" htmlFor="guest-bio">
          <textarea
            id="guest-bio"
            className={`${inputClass} min-h-28 resize-y`}
            value={draft.bio}
            onChange={(event) => update({ bio: event.target.value })}
            placeholder="On your page, and under your sets' descriptions."
            maxLength={DJ_GUEST_BIO_MAX_LENGTH}
          />
          <span className="self-end">
            <CharCount length={draft.bio.length} max={DJ_GUEST_BIO_MAX_LENGTH} />
          </span>
        </Field>
        <LinksEditor links={draft.links} onChange={(links) => update({ links })} />
        {triedSave && problem && (
          <p role="alert" className="text-sm text-den-accent-soft">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-den-line pt-4">
          {changed && <span className="mr-auto font-den-mono text-[11px] uppercase text-den-accent-soft">Unsaved changes</span>}
          {changed && (
            <Button size="sm" variant="quiet" onClick={() => setDraft(draftFrom(me))} disabled={saving}>
              Discard
            </Button>
          )}
          <Button type="submit" size="sm" variant="primary" disabled={!changed || saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </form>
      <FlashMessage flash={flash} />
    </Card>
  );
}
