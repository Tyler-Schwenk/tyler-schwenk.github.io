"use client";

import type { DentalProvider, DentalRecords } from "@/app/dental/dentalApi";
import { telHref } from "@/app/dental/dentalFormat";
import { VisitCard } from "./DentalTimeline";
import { RecordRow, Section } from "./DentalUi";

/**
 * the records by dentist: each provider's contact details, their visits, and any of their
 * files that aren't from a visit (letters, insurance, the lab slip).
 *
 * @param props.data - the records.
 */
export default function DentalProviders({ data }: { data: DentalRecords }) {
  const records = new Map(data.records.map((record) => [record.id, record]));
  const onVisits = new Set(data.visits.flatMap((visit) => visit.records));

  return (
    <div className="flex flex-col gap-6">
      {data.providers.map((provider) => {
        const visits = data.visits.filter((visit) => visit.provider === provider.id).sort((a, b) => (a.date < b.date ? -1 : 1));
        const otherFiles = data.records.filter((record) => record.provider === provider.id && !onVisits.has(record.id));
        return (
          <Section key={provider.id}>
            <ProviderHeader provider={provider} />
            {visits.length > 0 && (
              <>
                <h3 className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-stone-500">
                  {visits.length} visit{visits.length === 1 ? "" : "s"}
                </h3>
                <div className="flex flex-col gap-3">
                  {visits.map((visit) => (
                    <VisitCard key={`${visit.date}-${visit.title}`} visit={visit} provider={undefined} records={records} />
                  ))}
                </div>
              </>
            )}
            {otherFiles.length > 0 && (
              <>
                <h3 className="mb-1 mt-4 text-xs font-bold uppercase tracking-wide text-stone-500">Other files</h3>
                <ul>
                  {otherFiles.map((record) => (
                    <RecordRow key={record.id} record={record} />
                  ))}
                </ul>
              </>
            )}
          </Section>
        );
      })}
    </div>
  );
}

/**
 * a provider's name, role and contact details.
 *
 * @param props.provider - the provider.
 */
function ProviderHeader({ provider }: { provider: DentalProvider }) {
  return (
    <div>
      <h2 className="text-xl font-bold text-stone-900">{provider.name}</h2>
      <p className="text-sm font-medium text-teal-700">{provider.role}</p>
      {provider.practice && <p className="text-sm text-stone-600">{provider.practice}</p>}
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm text-stone-700">
        {provider.address && <ContactLine label="Address" value={provider.address} />}
        {provider.phone && <ContactLine label="Phone" value={provider.phone} href={telHref(provider.phone)} />}
        {provider.fax && <ContactLine label="Fax" value={provider.fax} />}
        {provider.email && <ContactLine label="Email" value={provider.email} href={`mailto:${provider.email}`} />}
        {provider.website && <ContactLine label="Web" value={provider.website.replace(/^https?:\/\//, "")} href={provider.website} />}
      </dl>
    </div>
  );
}

/**
 * one line of contact details.
 *
 * @param props.label - what it is.
 * @param props.value - what to show.
 * @param props.href - where it links, if anywhere.
 */
function ContactLine({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <>
      <dt className="text-stone-500">{label}</dt>
      <dd>
        {href ? (
          <a href={href} className="text-teal-700 hover:underline" target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </>
  );
}
