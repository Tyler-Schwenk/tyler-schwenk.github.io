"use client";

import { useState } from "react";
import type { KilnFiring } from "@/app/kiln/kilnApi";
import { toLocalInput } from "@/app/kiln/kilnFormat";
import { updateKilnFiring, type KilnFiringChanges } from "@/app/kiln/kilnJournalApi";
import { JournalError, useJournalAction } from "./JournalControls";

/** matches MAX_KILN_FIRING_NAME_LENGTH in the backend's schemas.py. */
const MAX_NAME_LENGTH = 100;
/** matches MAX_KILN_NOTE_LENGTH in the backend's schemas.py. */
const MAX_DESCRIPTION_LENGTH = 5000;

/** which form is open, if any. */
type Editing = "none" | "about" | "times";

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
 * the start and finish form, for trimming warm-up or cool-down off the graph. only fields
 * that were changed get sent, since the inputs drop the seconds.
 *
 * @param {object} props - component props.
 * @param {KilnFiring} props.firing - the firing, for the starting values.
 * @param {(changes: KilnFiringChanges) => Promise<boolean>} props.onSave - saves them. resolves true if it worked.
 * @param {boolean} props.busy - a save is going.
 * @param {() => void} props.onCancel - closes the form without saving.
 * @returns {JSX.Element} the form.
 */
function TimesForm({
  firing,
  onSave,
  busy,
  onCancel,
}: {
  firing: KilnFiring;
  onSave: (changes: KilnFiringChanges) => Promise<boolean>;
  busy: boolean;
  onCancel: () => void;
}) {
  const initialStart = toLocalInput(new Date(firing.started_at));
  const initialEnd = firing.ended_at ? toLocalInput(new Date(firing.ended_at)) : "";
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const finished = firing.ended_at !== null;
  const canSave = start !== "" && (!finished || end !== "") && !busy;

  /**
   * saves whichever times changed, or just closes if neither did.
   *
   * @param {React.FormEvent} event - the submit.
   */
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    const changes: KilnFiringChanges = {};
    if (start !== initialStart) changes.started_at = new Date(start).toISOString();
    if (finished && end !== initialEnd) changes.ended_at = new Date(end).toISOString();
    if (Object.keys(changes).length === 0) {
      onCancel();
      return;
    }
    onSave(changes);
  };

  return (
    <form className="kiln-note-form" onSubmit={handleSubmit}>
      <p className="kiln-empty">
        This only changes where the graph starts and stops. Every reading stays saved, so you can always move it back.
        {!finished && " The finish can be moved once the firing's done."}
      </p>
      <div className="kiln-note-form-row">
        <span className="kiln-note-form-label">Started</span>
        <input
          type="datetime-local"
          className="kiln-input kiln-input-time"
          value={start}
          onChange={(event) => setStart(event.target.value)}
          aria-label="When the firing started"
        />
      </div>
      {finished && (
        <div className="kiln-note-form-row">
          <span className="kiln-note-form-label">Finished</span>
          <input
            type="datetime-local"
            className="kiln-input kiln-input-time"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
            aria-label="When the firing finished"
          />
        </div>
      )}
      <div className="kiln-note-form-actions">
        <button type="submit" className="kiln-button" disabled={!canSave}>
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
 * a firing's name and description, which jude can write during the firing or after, and
 * his controls for moving its start and finish. all public, like the firing itself.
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
  const [editing, setEditing] = useState<Editing>("none");
  const action = useJournalAction(onAuthExpired);
  const name = showName ? firing.name : null;
  const hasAny = Boolean(firing.name || firing.description);

  if (!token && !name && !firing.description) return null;

  /**
   * saves changes to the firing, then closes the form.
   *
   * @param {KilnFiringChanges} changes - what to change.
   * @returns {Promise<boolean>} true if it worked.
   */
  const save = async (changes: KilnFiringChanges): Promise<boolean> => {
    if (!token) return false;
    const worked = await action.run(async () => {
      onChanged(await updateKilnFiring(firing.id, changes, token));
    });
    if (worked) setEditing("none");
    return worked;
  };

  return (
    <section className="kiln-section" aria-label="About this firing">
      <h2 className="kiln-section-title">About this firing</h2>
      {editing === "about" && (
        <AboutForm
          firing={firing}
          onSave={(nextName, nextDescription) => save({ name: nextName, description: nextDescription })}
          busy={action.busy}
          onCancel={() => setEditing("none")}
        />
      )}
      {editing === "times" && (
        <TimesForm firing={firing} onSave={save} busy={action.busy} onCancel={() => setEditing("none")} />
      )}
      {editing === "none" && (
        <div className="kiln-about-firing">
          {name && <p className="kiln-firing-name">{name}</p>}
          {firing.description && <p className="kiln-note-body">{firing.description}</p>}
          {token && !hasAny && <p className="kiln-empty">No name or description yet.</p>}
          {token && (
            <div className="kiln-journal-actions">
              <button type="button" onClick={() => setEditing("about")}>
                {hasAny ? "Edit name and description" : "Name this firing"}
              </button>
              <button type="button" onClick={() => setEditing("times")}>
                Adjust start and finish
              </button>
            </div>
          )}
        </div>
      )}
      <JournalError error={action.error} />
    </section>
  );
}
