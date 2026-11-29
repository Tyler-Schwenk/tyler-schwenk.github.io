"use client";

import { useState } from "react";
import type { KilnFiring } from "@/app/kiln/kilnApi";
import { updateKilnFiring } from "@/app/kiln/kilnJournalApi";
import { JournalError, useJournalAction } from "./JournalControls";

/** matches MAX_KILN_FIRING_NAME_LENGTH in the backend's schemas.py. */
const MAX_NAME_LENGTH = 100;
/** matches MAX_KILN_NOTE_LENGTH in the backend's schemas.py. */
const MAX_DESCRIPTION_LENGTH = 5000;

/**
 * the name and description form. blank fields clear them.
 *
 * @param {object} props - component props.
 * @param {KilnFiring} props.firing - the firing, for the starting values.
 * @param {(name: string, description: string) => Promise<boolean>} props.onSave - saves them. resolves true if it worked.
 * @param {boolean} props.busy - a save is going.
 * @param {() => void} props.onCancel - closes the form without saving.
 * @returns {JSX.Element} the form.
 */
function AboutForm({
  firing,
  onSave,
  busy,
  onCancel,
}: {
  firing: KilnFiring;
  onSave: (name: string, description: string) => Promise<boolean>;
  busy: boolean;
  onCancel: () => void;
}) {
  const [name, setName] = useState(firing.name ?? "");
  const [description, setDescription] = useState(firing.description ?? "");

  /**
   * saves both fields.
   *
   * @param {React.FormEvent} event - the submit.
   */
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!busy) onSave(name, description);
  };

  return (
    <form className="kiln-note-form" onSubmit={handleSubmit}>
      <input
        className="kiln-input"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={MAX_NAME_LENGTH}
        placeholder="Name, like Bisque #4 or Big plates glaze firing"
        aria-label="Firing name"
      />
      <textarea
        className="kiln-input"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={MAX_DESCRIPTION_LENGTH}
        placeholder="What's in it, cone, glazes, how it went..."
        rows={3}
        aria-label="Firing description"
      />
      <div className="kiln-note-form-actions">
        <button type="submit" className="kiln-button" disabled={busy}>
          {busy ? "Saving" : "Save"}
        </button>
        <button type="button" className="kiln-link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * a firing's name and description, which jude can write during the firing or after. both
 * are public, like the firing itself.
 *
 * @param {object} props - component props.
 * @param {KilnFiring} props.firing - the firing shown.
 * @param {boolean} props.showName - show the name here. off when the page title already is it.
 * @param {string | null} props.token - the kiln editor's jwt, or null for the public view.
 * @param {(firing: KilnFiring) => void} props.onChanged - gets the firing as saved, so the page updates right away.
 * @param {() => void} props.onAuthExpired - logs the editor out.
 * @returns {JSX.Element | null} the section, or nothing for a viewer when there's nothing to show.
 */
export default function FiringAbout({
  firing,
  showName,
  token,
  onChanged,
  onAuthExpired,
}: {
  firing: KilnFiring;
  showName: boolean;
  token: string | null;
  onChanged: (firing: KilnFiring) => void;
  onAuthExpired: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const action = useJournalAction(onAuthExpired);
  const name = showName ? firing.name : null;
  const hasAny = Boolean(firing.name || firing.description);

  if (!token && !name && !firing.description) return null;

  /**
   * saves the name and description, then closes the form.
   *
   * @param {string} nextName - the name, blank to clear it.
   * @param {string} nextDescription - the description, blank to clear it.
   * @returns {Promise<boolean>} true if it worked.
   */
  const save = async (nextName: string, nextDescription: string): Promise<boolean> => {
    if (!token) return false;
    const worked = await action.run(async () => {
      onChanged(await updateKilnFiring(firing.id, { name: nextName, description: nextDescription }, token));
    });
    if (worked) setEditing(false);
    return worked;
  };

  return (
    <section className="kiln-section" aria-label="About this firing">
      <h2 className="kiln-section-title">About this firing</h2>
      {editing ? (
        <AboutForm firing={firing} onSave={save} busy={action.busy} onCancel={() => setEditing(false)} />
      ) : (
        <div className="kiln-about-firing">
          {name && <p className="kiln-firing-name">{name}</p>}
          {firing.description && <p className="kiln-note-body">{firing.description}</p>}
          {token && !hasAny && <p className="kiln-empty">No name or description yet.</p>}
          {token && (
            <div className="kiln-journal-actions">
              <button type="button" onClick={() => setEditing(true)}>
                {hasAny ? "Edit name and description" : "Name this firing"}
              </button>
            </div>
          )}
        </div>
      )}
      <JournalError error={action.error} />
    </section>
  );
}
