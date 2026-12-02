"use client";

import { useId, useState } from "react";
import { djSetCoDjPath, type DjGuest } from "@/app/opium-den/djApi";
import { adminRequest, errorMessage, useAdminFetch } from "./adminApi";
import { Badge, Button, useInputClass } from "./ui";

/**
 * Who else played a set, for a b2b off one pair of decks: each added DJ with a Remove, and
 * a picker to add another. Saves as soon as one's picked. Works on the set on air too.
 * @param props.setId - The set.
 * @param props.ownerId - Its own DJ, who can't be added to it.
 * @param props.coDjs - The DJs added so far.
 * @param props.djs - Every DJ on the site to pick from (null while loading).
 * @param props.onChange - Called with the added DJs after one's added or removed.
 * @param props.onError - Called with what went wrong, for the card to show.
 */
export default function SetDjsEditor({
  setId,
  ownerId,
  coDjs,
  djs,
  onChange,
  onError,
}: {
  setId: number;
  ownerId: number;
  coDjs: DjGuest[];
  djs: DjGuest[] | null;
  onChange: (coDjs: DjGuest[]) => void;
  onError: (message: string) => void;
}) {
  const adminFetch = useAdminFetch();
  const inputClass = useInputClass();
  const selectId = useId();
  const [busy, setBusy] = useState(false);
  const onIt = new Set([ownerId, ...coDjs.map((dj) => dj.id)]);
  const choices = (djs ?? []).filter((dj) => !onIt.has(dj.id));

  const change = async (djId: number, method: "PUT" | "DELETE", failure: string) => {
    setBusy(true);
    try {
      const updated = await adminRequest<DjGuest[]>(adminFetch, djSetCoDjPath(setId, djId), failure, { method });
      if (updated) onChange(updated);
    } catch (err) {
      onError(errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-den-muted">
      <label htmlFor={selectId}>Played with</label>
      {coDjs.map((dj) => (
        <span key={dj.id} className="inline-flex items-center">
          <Badge tone="orange">{dj.name}</Badge>
          <Button
            size="sm"
            variant="quiet"
            disabled={busy}
            onClick={() => change(dj.id, "DELETE", `couldn't take ${dj.name} off the set`)}
            aria-label={`Take ${dj.name} off this set`}
          >
            Remove
          </Button>
        </span>
      ))}
      <div className="w-44">
        <select
          id={selectId}
          className={inputClass}
          value=""
          disabled={busy || choices.length === 0}
          onChange={(event) => change(Number(event.target.value), "PUT", "couldn't add them to the set")}
        >
          <option value="">Add a DJ...</option>
          {choices.map((dj) => (
            <option key={dj.id} value={dj.id}>
              {dj.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
