"use client";

import type { ReactNode } from "react";
import type { DentalRecord } from "@/app/dental/dentalApi";
import { formatDentalDate } from "@/app/dental/dentalFormat";
import { useDentalFiles } from "./DentalFiles";

/**
 * small pieces the dental page's views share: filter chips, tooth badges, a section card,
 * and the row a file gets in any list.
 */

/**
 * a toggle chip for filters.
 *
 * @param props.active - whether it's on.
 * @param props.onClick - flips it.
 * @param props.children - its label.
 */
export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  const tone = active ? "border-teal-700 bg-teal-700 text-white" : "border-stone-300 bg-white text-stone-700 hover:border-teal-600";
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${tone}`}>
      {children}
    </button>
  );
}

/**
 * tooth numbers as little badges.
 *
 * @param props.teeth - universal tooth numbers.
 */
export function ToothBadges({ teeth }: { teeth: string[] }) {
  if (teeth.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {teeth.map((tooth) => (
        <span key={tooth} className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-teal-800">
          #{tooth}
        </span>
      ))}
    </span>
  );
}

/**
 * a white card with an optional heading.
 *
 * @param props.title - the heading.
 * @param props.children - the content.
 * @param props.className - extra classes.
 */
export function Section({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-stone-200 bg-white p-4 sm:p-5 ${className}`}>
      {title && <h2 className="mb-3 text-lg font-bold text-stone-900">{title}</h2>}
      {children}
    </section>
  );
}

/**
 * one file in a list: its title, date and teeth, with view and download.
 *
 * @param props.record - the record.
 * @param props.showDate - show its date (lists inside a visit leave it out).
 */
export function RecordRow({ record, showDate = true }: { record: DentalRecord; showDate?: boolean }) {
  const { open, download } = useDentalFiles();
  return (
    <li className="flex items-center gap-3 border-t border-stone-100 py-2 first:border-t-0">
      <button type="button" onClick={() => open(record)} className="min-w-0 flex-1 text-left">
        <span className="block truncate font-medium text-stone-900 hover:text-teal-700 hover:underline">{record.title}</span>
        <span className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
          {showDate && <span>{formatDentalDate(record.date)}</span>}
          <ToothBadges teeth={record.teeth} />
          {record.notes && <span className="truncate">{record.notes}</span>}
        </span>
      </button>
      <button
        type="button"
        onClick={() => void download(record)}
        className="shrink-0 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:border-teal-600 print:hidden"
      >
        Download
      </button>
    </li>
  );
}
