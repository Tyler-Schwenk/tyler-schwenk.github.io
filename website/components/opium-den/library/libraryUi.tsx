"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { DEN_INPUT_CLASS } from "@/components/opium-den/DenForm";

/** small shared pieces of the library: chips, text buttons and one-line forms. */

export const TEXT_BUTTON_CLASS =
  "font-den-mono text-[11px] uppercase text-den-muted transition-colors hover:text-den-accent-soft disabled:opacity-40";

/** a pill you tap on and off, big enough for a thumb. */
export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-10 min-w-10 rounded-full border px-3.5 text-sm transition active:scale-95 ${
        on ? "border-den-accent bg-den-accent text-white" : "border-den-ink/30 bg-den-raised hover:border-den-ink"
      }`}
    >
      {children}
    </button>
  );
}

/** a labelled row of chips. */
export function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="font-den-mono text-[11px] uppercase text-den-muted">{label}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** a button that turns into a one-line box to name something, like a new tag or playlist. */
export function NameForm({
  openLabel,
  placeholder,
  initial = "",
  onSave,
}: {
  openLabel: string;
  placeholder: string;
  initial?: string;
  onSave: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initial);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    onSave(name.trim());
    setName(initial);
    setOpen(false);
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${TEXT_BUTTON_CLASS} min-h-10 px-1`}>
        {openLabel}
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="flex min-w-0 items-center gap-3">
      <input
        autoFocus
        aria-label={placeholder}
        placeholder={placeholder}
        value={name}
        maxLength={40}
        onChange={(event) => setName(event.target.value)}
        className={`${DEN_INPUT_CLASS} max-w-48`}
      />
      <button type="submit" className={TEXT_BUTTON_CLASS}>
        Save
      </button>
      <button type="button" onClick={() => setOpen(false)} className={TEXT_BUTTON_CLASS}>
        Cancel
      </button>
    </form>
  );
}
