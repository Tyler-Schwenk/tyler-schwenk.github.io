"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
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

const ME_PATH = `${DJ_GUESTS_PATH}/me`;
const PHOTO_PATH = `${ME_PATH}/photo`;
const EMPTY_LINK: DjGuestLink = { label: "", url: "" };

/** what the profile form edits, as typed. */
type ProfileDraft = { name: string; bio: string; email: string; links: DjGuestLink[] };

/**
 * the form's starting point: the saved profile, blanks for what isn't set.
 *
 * @param {DjGuestMe} me - the saved profile.
 * @returns {ProfileDraft} the draft.
 */
function draftFrom(me: DjGuestMe): ProfileDraft {
  return { name: me.name, bio: me.bio ?? "", email: me.email ?? "", links: me.links };
}

/**
 * the draft as the backend wants it: trimmed, and links missing a url left out.
 *
 * @param {ProfileDraft} draft - the form.
 * @returns {object} the PATCH body.
 */
function draftBody(draft: ProfileDraft) {
  const links = draft.links
    .map((link) => ({ label: link.label.trim(), url: link.url.trim() }))
    .filter((link) => link.url);
  return { name: draft.name.trim(), bio: draft.bio.trim(), email: draft.email.trim() || null, links };
}

/**
 * the guest's photo: a preview, a picker to add or replace it, and remove. it shows on
 * their page, and stands in for a cover on their sets without one.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the guest's profile.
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
      <div className="flex items-center gap-3">
        {me.photo_id === null ? (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-den-bg text-xs text-den-faint">
            No photo
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={djGuestPhotoUrl(me.id, me.photo_id, true)} alt="Your photo" className="h-20 w-20 shrink-0 rounded-full object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <DropZone
            label={busy ? "Working..." : me.photo_id === null ? "Add a photo" : "Replace your photo"}
            hint="On your page, and on your sets that don't have a cover"
            accept="image/*"
            onFiles={upload}
            disabled={busy}
          />
        </div>
      </div>
      {me.photo_id !== null && (
        <Button
          size="sm"
          variant="danger"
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
 * the links on their page: a label and a url per row, up to DJ_GUEST_MAX_LINKS.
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
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-den-muted">Links</span>
      {links.map((link, index) => (
        <div key={index} className="flex flex-col gap-2 sm:flex-row">
          <input
            aria-label={`Link ${index + 1} label`}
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
            maxLength={DJ_GUEST_LINK_URL_MAX_LENGTH}
          />
          <Button size="sm" variant="quiet" onClick={() => onChange(links.filter((_, i) => i !== index))}>
            Remove
          </Button>
        </div>
      ))}
      {links.length < DJ_GUEST_MAX_LINKS && (
        <Button size="sm" className="self-start" onClick={() => onChange([...links, EMPTY_LINK])}>
          Add a link
        </Button>
      )}
    </div>
  );
}

/**
 * the guest's profile: their dj name, the bit about them, their links and photo (all on
 * their public page), and their email (only tyler sees it).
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
  const [flash, showFlash] = useFlash();
  const changed = JSON.stringify(draftBody(draft)) !== JSON.stringify(draftBody(draftFrom(me)));
  const update = (fields: Partial<ProfileDraft>) => setDraft((current) => ({ ...current, ...fields }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!changed || !draft.name.trim()) return;
    setSaving(true);
    try {
      const updated = await adminRequest<DjGuestMe>(adminFetch, ME_PATH, "couldn't save your profile", jsonBody("PATCH", draftBody(draft)));
      if (updated) {
        onChange(updated);
        setDraft(draftFrom(updated));
        showFlash("success", "Saved.");
      }
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setSaving(false);
  };

  return (
    <Card className="mb-4 flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-den-ink">Your page</h2>
        <Link href={djProfilePath(me.handle)} className="text-xs text-den-muted underline hover:text-den-accent-soft">
          See it
        </Link>
      </div>
      <ProfilePhoto me={me} onChange={onChange} />
      <form onSubmit={save} className="flex flex-col gap-3">
        <Field label="DJ name" htmlFor="guest-name">
          <input
            id="guest-name"
            className={inputClass}
            value={draft.name}
            onChange={(event) => update({ name: event.target.value })}
            maxLength={DJ_GUEST_NAME_MAX_LENGTH}
          />
        </Field>
        <Field label="About you" htmlFor="guest-bio">
          <textarea
            id="guest-bio"
            className={`${inputClass} min-h-24 resize-y`}
            value={draft.bio}
            onChange={(event) => update({ bio: event.target.value })}
            placeholder="On your page, and under your sets' descriptions."
            maxLength={DJ_GUEST_BIO_MAX_LENGTH}
          />
        </Field>
        <LinksEditor links={draft.links} onChange={(links) => update({ links })} />
        <Field label="Email (only Tyler sees it)" htmlFor="guest-email">
          <input
            id="guest-email"
            type="email"
            className={inputClass}
            value={draft.email}
            onChange={(event) => update({ email: event.target.value })}
            autoComplete="email"
          />
        </Field>
        <Button type="submit" size="sm" variant="primary" className="self-end" disabled={!changed || !draft.name.trim() || saving}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </form>
      <FlashMessage flash={flash} />
    </Card>
  );
}
