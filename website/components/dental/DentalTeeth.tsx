"use client";

import type { DentalRecords } from "@/app/dental/dentalApi";
import { LOWER_TEETH, UPPER_TEETH, formatDentalDate, toothHistory, toothMarks } from "@/app/dental/dentalFormat";
import { RecordThumb } from "./DentalFiles";
import { VisitCard } from "./DentalTimeline";
import { RecordRow, Section } from "./DentalUi";

/** how a tooth's button looks on the chart, by what the records say about it. */
const MARK_CLASS = {
  watch: "border-amber-500 bg-amber-100 text-amber-900",
  history: "border-teal-600 bg-teal-50 text-teal-900",
  none: "border-stone-200 bg-white text-stone-400",
} as const;

/**
 * the records tooth by tooth: a chart to pick one, then where it stands, every visit that
 * touched it, and its x-rays oldest first so changes show.
 *
 * @param props.data - the records.
 * @param props.tooth - the tooth picked, or null.
 * @param props.onPickTooth - picks a tooth.
 */
export default function DentalTeeth({
  data,
  tooth,
  onPickTooth,
}: {
  data: DentalRecords;
  tooth: string | null;
  onPickTooth: (tooth: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <ToothChart data={data} selected={tooth} onPick={onPickTooth} />
      {tooth ? <ToothDetail data={data} tooth={tooth} /> : <p className="text-stone-500">Pick a tooth to see its history.</p>}
    </div>
  );
}

/**
 * all 32 teeth as a dentist's chart (upper row #1-16, lower row #32-17), coloured by what
 * the records say about each.
 *
 * @param props.data - the records.
 * @param props.selected - the tooth picked, or null.
 * @param props.onPick - picks a tooth.
 */
function ToothChart({ data, selected, onPick }: { data: DentalRecords; selected: string | null; onPick: (tooth: string) => void }) {
  const marks = toothMarks(data);
  const row = (teeth: string[]) => (
    <div className="grid grid-cols-16 gap-0.5 sm:gap-1">
      {teeth.map((number) => (
        <button
          key={number}
          type="button"
          onClick={() => onPick(number)}
          aria-pressed={selected === number}
          className={`rounded border py-1.5 font-mono text-[11px] font-semibold sm:text-sm ${MARK_CLASS[marks.get(number) ?? "none"]} ${selected === number ? "ring-2 ring-stone-900 ring-offset-1" : ""}`}
        >
          {number}
        </button>
      ))}
    </div>
  );
  return (
    <Section className="print:hidden">
      <div className="mb-1 flex justify-between text-[11px] uppercase tracking-wide text-stone-400">
        <span>Patient&apos;s right</span>
        <span>Upper</span>
        <span>Patient&apos;s left</span>
      </div>
      {row(UPPER_TEETH)}
      <div className="h-2" />
      {row(LOWER_TEETH)}
      <div className="mt-1 text-center text-[11px] uppercase tracking-wide text-stone-400">Lower</div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-stone-600">
        <Legend className={MARK_CLASS.watch} label="Keep an eye on" />
        <Legend className={MARK_CLASS.history} label="Has history" />
        <Legend className={MARK_CLASS.none} label="Nothing in the records" />
      </div>
    </Section>
  );
}

/**
 * one swatch and its meaning.
 *
 * @param props.className - the swatch's colours.
 * @param props.label - what it means.
 */
function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded border ${className}`} />
      {label}
    </span>
  );
}

/**
 * everything about one tooth: where it stands, its visits, its x-rays over time, and any
 * other files about it.
 *
 * @param props.data - the records.
 * @param props.tooth - the tooth.
 */
function ToothDetail({ data, tooth }: { data: DentalRecords; tooth: string }) {
  const history = toothHistory(data, tooth);
  const providers = new Map(data.providers.map((provider) => [provider.id, provider]));
  const records = new Map(data.records.map((record) => [record.id, record]));
  const empty = history.statuses.length + history.visits.length + history.images.length + history.files.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <Section title={`Tooth #${tooth}`}>
        {empty && <p className="text-stone-500">Nothing in these records about this tooth.</p>}
        {history.statuses.map((status) => (
          <div key={status.status} className="mb-2">
            <p className="font-semibold text-stone-900">
              {status.status}
              {status.watch && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-800">Watch</span>}
            </p>
            {status.detail && <p className="text-sm text-stone-600">{status.detail}</p>}
          </div>
        ))}
      </Section>

      {history.images.length > 0 && (
        <Section title={`X-rays and photos (${history.images.length}), oldest first`}>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {history.images.map((record) => (
              <li key={record.id}>
                <RecordThumb record={record} className="h-32 w-full sm:h-40" />
                <p className="mt-1 font-mono text-xs font-semibold text-teal-700">{formatDentalDate(record.date)}</p>
                <p className="text-xs text-stone-700">{record.title}</p>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {history.visits.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-stone-900">Visits ({history.visits.length}), oldest first</h2>
          {history.visits.map((visit) => (
            <VisitCard key={`${visit.date}-${visit.title}`} visit={visit} provider={providers.get(visit.provider)} records={records} />
          ))}
        </div>
      )}

      {history.files.length > 0 && (
        <Section title="Other files about it">
          <ul>
            {history.files.map((record) => (
              <RecordRow key={record.id} record={record} />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
