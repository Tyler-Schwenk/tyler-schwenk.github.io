"use client";

import { useState } from "react";
import type { DentalRecordCategory, DentalRecords } from "@/app/dental/dentalApi";
import { CATEGORY_LABELS, groupRecords } from "@/app/dental/dentalFormat";
import { Chip, RecordRow, Section } from "./DentalUi";

/**
 * every file, searchable and grouped by kind of document.
 *
 * @param props.data - the records.
 */
export default function DentalFileList({ data }: { data: DentalRecords }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<DentalRecordCategory | null>(null);
  const groups = groupRecords(data.records, query, category);
  const presentCategories = (Object.keys(CATEGORY_LABELS) as DentalRecordCategory[]).filter((c) => data.records.some((r) => r.category === c));

  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search files (title, tooth like #31, notes)"
        className="mb-3 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-base focus:border-teal-600 focus:outline-none print:hidden"
      />
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <Chip active={category === null} onClick={() => setCategory(null)}>
          Everything
        </Chip>
        {presentCategories.map((c) => (
          <Chip key={c} active={category === c} onClick={() => setCategory(category === c ? null : c)}>
            {CATEGORY_LABELS[c]}
          </Chip>
        ))}
      </div>
      {groups.length === 0 && <p className="text-stone-500">No files match.</p>}
      <div className="flex flex-col gap-4">
        {groups.map((group) => (
          <Section key={group.category} title={`${CATEGORY_LABELS[group.category]} (${group.records.length})`}>
            <ul>
              {group.records.map((record) => (
                <RecordRow key={record.id} record={record} />
              ))}
            </ul>
          </Section>
        ))}
      </div>
    </div>
  );
}
