"use client";

import { useMemo, useState } from "react";
import type { DentalProvider, DentalRecord, DentalVisit, DentalVisitKind, DentalRecords } from "@/app/dental/dentalApi";
import { VISIT_KIND_LABELS, VISIT_KIND_NAMES, buildTimeline, formatDentalDate } from "@/app/dental/dentalFormat";
import { RecordThumb } from "./DentalFiles";
import { Chip, RecordRow, ToothBadges } from "./DentalUi";

/** the colour of each visit kind's dot on the timeline. */
const KIND_DOT_CLASS: Record<DentalVisitKind, string> = {
  procedure: "bg-rose-600",
  exam: "bg-teal-600",
  consult: "bg-indigo-500",
  "follow-up": "bg-stone-400",
  cleaning: "bg-sky-500",
  other: "bg-stone-400",
};

/**
 * the timeline: every visit, newest first, filterable by kind, with x-rays and photos mixed in
 * on their own dates if asked. each visit opens up to its clinical notes and files.
 *
 * @param props.data - the records.
 */
export default function DentalTimeline({ data }: { data: DentalRecords }) {
  const [kinds, setKinds] = useState<DentalVisitKind[]>([]);
  const [showImaging, setShowImaging] = useState(false);
  const [oldestFirst, setOldestFirst] = useState(false);

  const entries = useMemo(
    () => buildTimeline(data.visits, data.records, { kinds, showImaging, oldestFirst }),
    [data, kinds, showImaging, oldestFirst]
  );
  const presentKinds = (Object.keys(VISIT_KIND_LABELS) as DentalVisitKind[]).filter((kind) => data.visits.some((visit) => visit.kind === kind));
  const providers = new Map(data.providers.map((provider) => [provider.id, provider]));
  const records = new Map(data.records.map((record) => [record.id, record]));

  const toggleKind = (kind: DentalVisitKind) =>
    setKinds((current) => (current.includes(kind) ? current.filter((k) => k !== kind) : [...current, kind]));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Chip active={kinds.length === 0} onClick={() => setKinds([])}>
          All visits
        </Chip>
        {presentKinds.map((kind) => (
          <Chip key={kind} active={kinds.includes(kind)} onClick={() => toggleKind(kind)}>
            {VISIT_KIND_LABELS[kind]}
          </Chip>
        ))}
        <span className="mx-1 h-6 w-px bg-stone-300" />
        <Chip active={showImaging} onClick={() => setShowImaging(!showImaging)}>
          X-rays and photos
        </Chip>
        <Chip active={oldestFirst} onClick={() => setOldestFirst(!oldestFirst)}>
          Oldest first
        </Chip>
      </div>

      {entries.length === 0 && <p className="text-stone-500">Nothing matches those filters.</p>}
      <ol className="relative border-l-2 border-stone-200 pl-5 sm:pl-7">
        {entries.map((entry) =>
          entry.type === "visit" ? (
            <li key={`visit-${entry.date}-${entry.visit.title}`} className="relative mb-4">
              <span className={`absolute -left-[1.85rem] top-4 h-3.5 w-3.5 rounded-full ring-4 ring-stone-50 sm:-left-[2.35rem] ${KIND_DOT_CLASS[entry.visit.kind]}`} />
              <VisitCard visit={entry.visit} provider={providers.get(entry.visit.provider)} records={records} />
            </li>
          ) : (
            <li key={`image-${entry.record.id}`} className="relative mb-4">
              <span className="absolute -left-[1.7rem] top-3 h-2.5 w-2.5 rounded-sm bg-amber-500 ring-4 ring-stone-50 sm:-left-[2.2rem]" />
              <ImageEntry record={entry.record} />
            </li>
          )
        )}
      </ol>
    </div>
  );
}

/**
 * one visit: date, title, who, teeth and summary, opening up to the clinical notes and files.
 *
 * @param props.visit - the visit.
 * @param props.provider - who it was with.
 * @param props.records - every record by id, to look the visit's files up.
 */
export function VisitCard({
  visit,
  provider,
  records,
}: {
  visit: DentalVisit;
  provider: DentalProvider | undefined;
  records: Map<string, DentalRecord>;
}) {
  const [open, setOpen] = useState(false);
  const files = visit.records.map((id) => records.get(id)).filter((record): record is DentalRecord => record !== undefined);

  return (
    <article className="rounded-xl border border-stone-200 bg-white">
      <button type="button" onClick={() => setOpen(!open)} className="w-full p-4 text-left" aria-expanded={open}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-sm font-semibold text-teal-700">{formatDentalDate(visit.date)}</span>
          <span className="text-xs uppercase tracking-wide text-stone-500">{VISIT_KIND_NAMES[visit.kind]}</span>
          <ToothBadges teeth={visit.teeth} />
        </div>
        <h3 className="mt-1 text-lg font-bold text-stone-900">{visit.title}</h3>
        {provider && <p className="text-sm text-stone-500">{provider.name}</p>}
        <p className="mt-2 text-stone-700">{visit.summary}</p>
        <p className="mt-2 text-sm font-semibold text-teal-700 print:hidden">
          {open ? "Hide details" : `Clinical notes and ${files.length} file${files.length === 1 ? "" : "s"}`}
        </p>
      </button>
      {/* always rendered for print, so a printed page has the notes too */}
      <div className={`border-t border-stone-100 p-4 ${open ? "" : "hidden print:block"}`}>
        {visit.clinical_notes && (
          <>
            <h4 className="mb-1 text-xs font-bold uppercase tracking-wide text-stone-500">Clinical notes</h4>
            <p className="mb-4 whitespace-pre-line rounded-lg bg-stone-50 p-3 font-mono text-[13px] leading-relaxed text-stone-800">
              {visit.clinical_notes}
            </p>
          </>
        )}
        {files.length > 0 && (
          <>
            <h4 className="mb-1 text-xs font-bold uppercase tracking-wide text-stone-500">Files from this visit</h4>
            <ul>
              {files.map((record) => (
                <RecordRow key={record.id} record={record} showDate={false} />
              ))}
            </ul>
          </>
        )}
      </div>
    </article>
  );
}

/**
 * an x-ray or photo on the timeline: a preview and its title.
 *
 * @param props.record - the imaging record.
 */
function ImageEntry({ record }: { record: DentalRecord }) {
  return (
    <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
      <RecordThumb record={record} className="h-24 w-32 shrink-0 sm:h-28 sm:w-40" />
      <div className="min-w-0">
        <p className="font-mono text-sm font-semibold text-amber-800">{formatDentalDate(record.date)}</p>
        <p className="font-semibold text-stone-900">{record.title}</p>
        <ToothBadges teeth={record.teeth} />
      </div>
    </div>
  );
}
