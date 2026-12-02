"use client";

import { useState } from "react";
import type { DentalRecords } from "@/app/dental/dentalApi";
import { formatDentalDate, imagingRecords, imagingTeeth } from "@/app/dental/dentalFormat";
import { RecordThumb } from "./DentalFiles";
import { Chip, ToothBadges } from "./DentalUi";

/**
 * every x-ray and photo in date order, filterable by tooth, so the same tooth can be
 * compared before and after. tap one to open it full size.
 *
 * @param props.data - the records.
 */
export default function DentalImaging({ data }: { data: DentalRecords }) {
  const [tooth, setTooth] = useState<string | null>(null);
  const images = imagingRecords(data.records, tooth);
  const teeth = imagingTeeth(data.records);

  if (teeth.length === 0 && images.length === 0) return <p className="text-stone-500">No x-rays or photos yet.</p>;

  return (
    <div>
      <p className="mb-2 text-sm text-stone-600 print:hidden">Pick a tooth to see only the images that show it, oldest first.</p>
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <Chip active={tooth === null} onClick={() => setTooth(null)}>
          All teeth
        </Chip>
        {teeth.map((number) => (
          <Chip key={number} active={tooth === number} onClick={() => setTooth(number)}>
            #{number}
          </Chip>
        ))}
      </div>
      <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((record, index) => (
          <li key={record.id} className="rounded-xl border border-stone-200 bg-white p-3">
            <RecordThumb record={record} className="h-56 w-full" />
            <p className="mt-2 font-mono text-sm font-semibold text-teal-700">
              {index + 1}. {formatDentalDate(record.date)}
            </p>
            <p className="font-semibold text-stone-900">{record.title}</p>
            <ToothBadges teeth={record.teeth} />
          </li>
        ))}
      </ol>
    </div>
  );
}
