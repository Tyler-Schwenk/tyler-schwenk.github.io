"use client";

import { useEffect, useState } from "react";
import type { DentalRecord, DentalRecords } from "@/app/dental/dentalApi";
import { formatDentalDate, imagingRecords, imagingTeeth } from "@/app/dental/dentalFormat";
import { RecordThumb, useDentalFiles } from "./DentalFiles";
import { Chip, ToothBadges } from "./DentalUi";

/**
 * every x-ray and photo, newest first, filterable by tooth, so the same tooth can be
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
      <p className="mb-2 text-sm text-stone-600 print:hidden">Pick a tooth to see only the images that show it, newest first.</p>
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
        {images.map((record) => (
          <li key={record.id} className="rounded-xl border border-stone-200 bg-white p-3">
            <RecordThumb record={record} className="h-56 w-full" />
            <p className="mt-2 font-mono text-sm font-semibold text-teal-700">
              {formatDentalDate(record.date)}
            </p>
            <p className="font-semibold text-stone-900">{record.title}</p>
            <ToothBadges teeth={record.teeth} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * a near full-screen popup of every x-ray and photo, newest first. tap one to open it
 * full size (the viewer opens on top), or download it straight from the grid.
 *
 * @param props.records - the imaging records, newest first.
 * @param props.onClose - closes it.
 */
export function XrayGallery({ records, onClose }: { records: DentalRecord[]; onClose: () => void }) {
  const { download } = useDentalFiles();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 bg-black/70 p-2 sm:p-6 print:hidden" role="dialog" aria-modal="true" aria-label="X-rays and photos" onClick={onClose}>
      <div className="mx-auto flex h-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-stone-50" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-stone-200 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold text-stone-900">X-rays and photos</p>
            <p className="text-xs text-stone-500">{records.length} images, newest first. Tap one to see it full size.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg bg-stone-900 px-3 py-2 text-sm font-semibold text-white">
            Close
          </button>
        </div>
        <ol className="grid flex-1 grid-cols-1 content-start gap-4 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-3">
          {records.map((record) => (
            <li key={record.id} className="rounded-xl border border-stone-200 bg-white p-3">
              <RecordThumb record={record} className="h-56 w-full" />
              <div className="mt-2 flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-sm font-semibold text-teal-700">{formatDentalDate(record.date)}</p>
                  <p className="font-semibold text-stone-900">{record.title}</p>
                  <ToothBadges teeth={record.teeth} />
                </div>
                <button
                  type="button"
                  onClick={() => void download(record)}
                  className="shrink-0 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:border-teal-600"
                >
                  Download
                </button>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
