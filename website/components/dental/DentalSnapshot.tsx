"use client";

import type { DentalProvider, DentalRecords, DentalToothStatus } from "@/app/dental/dentalApi";
import { formatDentalDate, keyRecords, telHref } from "@/app/dental/dentalFormat";
import { RecordRow, Section, ToothBadges } from "./DentalUi";

/**
 * the top of the page, for a dentist taking the patient on: why he's coming in, what to know
 * before treating, what's open, what's due, where each tooth stands, the files to start with,
 * who's treated him, and what isn't in these records. everything below it is the history.
 *
 * @param props.data - the records.
 * @param props.onPickTooth - opens a tooth's history (the "by tooth" view).
 */
export default function DentalSnapshot({ data, onPickTooth }: { data: DentalRecords; onPickTooth: (tooth: string) => void }) {
  const { overview } = data;
  const keyFiles = keyRecords(data);
  return (
    <div className="flex flex-col gap-4">
      {overview.reason && (
        <section className="rounded-xl border border-teal-200 bg-teal-50 p-4 sm:p-5">
          <h2 className="mb-1 text-lg font-bold text-teal-900">Why he&apos;s coming in</h2>
          <p className="leading-relaxed text-teal-950">{overview.reason}</p>
        </section>
      )}

      {overview.alerts.length > 0 && (
        <section className="rounded-xl border border-rose-200 bg-rose-50 p-4 sm:p-5">
          <h2 className="mb-2 text-lg font-bold text-rose-900">Before treating</h2>
          <BulletList items={overview.alerts} className="text-rose-950" />
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
        {overview.open_items.length > 0 && (
          <Section title="Still open / to watch">
            <BulletList items={overview.open_items} />
          </Section>
        )}
        {overview.key_dates.length > 0 && (
          <Section title="Key dates">
            <dl className="flex flex-col gap-2 text-sm">
              {overview.key_dates.map((keyDate) => (
                <div key={keyDate.label}>
                  <dt className="text-stone-500">{keyDate.label}</dt>
                  <dd className="font-semibold text-stone-900">{keyDate.date ? formatDentalDate(keyDate.date) : "Not in these records"}</dd>
                  {keyDate.note && <dd className="text-stone-600">{keyDate.note}</dd>}
                </div>
              ))}
            </dl>
          </Section>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {data.tooth_status.length > 0 && (
          <Section title="Current teeth">
            <p className="-mt-2 mb-2 text-xs text-stone-500 print:hidden">Tap one for its visits, notes and x-rays, newest first.</p>
            <ul>
              {data.tooth_status.map((status) => (
                <ToothStatusRow key={status.teeth.join("-")} status={status} onPick={() => onPickTooth(status.teeth[0])} />
              ))}
            </ul>
          </Section>
        )}
        {keyFiles.length > 0 && (
          <Section title="Start with these files">
            <ul>
              {keyFiles.map((record) => (
                <RecordRow key={record.id} record={record} />
              ))}
            </ul>
          </Section>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {overview.good_to_know.length > 0 && (
          <Section title="Good to know">
            <BulletList items={overview.good_to_know} />
          </Section>
        )}
        <Section title="Care team">
          <ul className="flex flex-col gap-2 text-sm">
            {data.providers.map((provider) => (
              <CareTeamRow key={provider.id} provider={provider} />
            ))}
          </ul>
          {overview.not_included.length > 0 && (
            <>
              <h3 className="mb-1 mt-4 text-xs font-bold uppercase tracking-wide text-stone-500">Not in these records</h3>
              <BulletList items={overview.not_included} />
            </>
          )}
        </Section>
      </div>

      <Section title="History in brief">
        <p className="leading-relaxed text-stone-700">{overview.summary}</p>
      </Section>
    </div>
  );
}

/**
 * one line of the current teeth: the teeth, what's there, and the story behind it.
 *
 * @param props.status - the tooth status.
 * @param props.onPick - opens the first tooth's history.
 */
function ToothStatusRow({ status, onPick }: { status: DentalToothStatus; onPick: () => void }) {
  return (
    <li className="border-t border-stone-100 first:border-t-0">
      <button type="button" onClick={onPick} className="w-full py-2.5 text-left hover:bg-stone-50">
        <span className="flex flex-wrap items-center gap-2">
          <ToothBadges teeth={status.teeth} />
          {status.watch && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-800">Watch</span>}
          <span className="font-semibold text-stone-900">{status.status}</span>
        </span>
        {status.detail && <span className="mt-1 block text-sm text-stone-600">{status.detail}</span>}
      </button>
    </li>
  );
}

/**
 * a provider in one or two lines: who, what they do, how to reach them.
 *
 * @param props.provider - the provider.
 */
function CareTeamRow({ provider }: { provider: DentalProvider }) {
  return (
    <li>
      <span className="font-semibold text-stone-900">{provider.name}</span>
      <span className="text-stone-600"> - {provider.role}</span>
      {provider.practice && <span className="block text-stone-500">{provider.practice}</span>}
      {provider.phone && (
        <a href={telHref(provider.phone)} className="block text-teal-700 hover:underline">
          {provider.phone}
        </a>
      )}
    </li>
  );
}

/**
 * a plain bulleted list.
 *
 * @param props.items - the bullets.
 * @param props.className - text colour and the like.
 */
function BulletList({ items, className = "text-stone-700" }: { items: string[]; className?: string }) {
  return (
    <ul className={`list-disc space-y-1 pl-5 text-sm ${className}`}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
