"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { fetchRecordFile, type DentalAccess, type DentalRecord } from "@/app/dental/dentalApi";
import { fileName, formatDentalDate, isImageFile } from "@/app/dental/dentalFormat";

/**
 * opening and downloading the record files. they're private, so a plain <a href> or <img src>
 * can't fetch them (no way to send the login); each one's fetched with the access header
 * instead, kept as a blob url for the rest of the visit, and shown in the viewer.
 */

interface DentalFilesValue {
  /** the file as a blob url, fetched once and kept. */
  fileUrl: (record: DentalRecord) => Promise<string>;
  /** opens the viewer on a record. */
  open: (record: DentalRecord) => void;
  /** downloads a record's file under its own name. */
  download: (record: DentalRecord) => Promise<void>;
}

const DentalFilesContext = createContext<DentalFilesValue | null>(null);

/**
 * the file helpers, for anything under DentalFilesProvider.
 *
 * @returns {DentalFilesValue} fileUrl, open and download.
 * @throws {Error} outside the provider.
 */
export function useDentalFiles(): DentalFilesValue {
  const value = useContext(DentalFilesContext);
  if (!value) throw new Error("useDentalFiles needs a DentalFilesProvider above it");
  return value;
}

/**
 * saves a blob as a file by clicking a temporary link to it.
 *
 * @param {string} url - a blob url.
 * @param {string} name - the file name to save as.
 */
export function saveBlobUrl(url: string, name: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * holds the fetched files and the viewer for everything inside it.
 *
 * @param props.access - how to fetch the files.
 * @param props.children - the page.
 */
export function DentalFilesProvider({ access, children }: { access: DentalAccess; children: ReactNode }) {
  const cache = useRef(new Map<string, Promise<string>>());
  const [viewing, setViewing] = useState<DentalRecord | null>(null);

  useEffect(() => {
    const urls = cache.current;
    return () => {
      for (const pending of urls.values()) pending.then(URL.revokeObjectURL, () => undefined);
      urls.clear();
    };
  }, [access]);

  const fileUrl = useCallback(
    (record: DentalRecord) => {
      const cached = cache.current.get(record.id);
      if (cached) return cached;
      const pending = fetchRecordFile(access, record.id).then((blob) => URL.createObjectURL(blob));
      // a failure isn't kept, so trying again refetches
      pending.catch(() => cache.current.delete(record.id));
      cache.current.set(record.id, pending);
      return pending;
    },
    [access]
  );

  const download = useCallback(async (record: DentalRecord) => saveBlobUrl(await fileUrl(record), fileName(record)), [fileUrl]);

  const value = useMemo(() => ({ fileUrl, open: setViewing, download }), [fileUrl, download]);

  return (
    <DentalFilesContext.Provider value={value}>
      {children}
      {viewing && <RecordViewer record={viewing} onClose={() => setViewing(null)} />}
    </DentalFilesContext.Provider>
  );
}

/**
 * a record's file as a blob url, loaded on mount.
 *
 * @param {DentalRecord} record - the record.
 * @returns {{ url: string | null; error: string | null }} the url once it's loaded, or why it couldn't be.
 */
export function useRecordUrl(record: DentalRecord): { url: string | null; error: string | null } {
  const { fileUrl } = useDentalFiles();
  const [state, setState] = useState<{ id: string; url: string | null; error: string | null }>({ id: record.id, url: null, error: null });

  useEffect(() => {
    let live = true;
    fileUrl(record).then(
      (url) => live && setState({ id: record.id, url, error: null }),
      (err: unknown) => live && setState({ id: record.id, url: null, error: err instanceof Error ? err.message : "couldn't load it" })
    );
    return () => {
      live = false;
    };
  }, [fileUrl, record]);

  // a stale state from the last record shows as loading, not the wrong file
  return state.id === record.id ? { url: state.url, error: state.error } : { url: null, error: null };
}

/**
 * a small preview of an image record, which opens the viewer when tapped. pdfs get a label instead.
 *
 * @param props.record - the record.
 * @param props.className - sizing for the tile.
 */
export function RecordThumb({ record, className = "h-40 w-full" }: { record: DentalRecord; className?: string }) {
  const { open } = useDentalFiles();
  return (
    <button
      type="button"
      onClick={() => open(record)}
      className={`overflow-hidden rounded-lg border border-stone-200 bg-stone-900 ${className}`}
      aria-label={`Open ${record.title}`}
    >
      {isImageFile(record) ? <ThumbImage record={record} /> : <span className="text-sm font-semibold text-stone-100">PDF - tap to open</span>}
    </button>
  );
}

/**
 * the image inside a RecordThumb.
 *
 * @param props.record - an image record.
 */
function ThumbImage({ record }: { record: DentalRecord }) {
  const { url, error } = useRecordUrl(record);
  if (error) return <span className="p-2 text-xs text-red-300">{error}</span>;
  if (!url) return <span className="text-xs text-stone-400">loading...</span>;
  // eslint-disable-next-line @next/next/no-img-element -- a private blob url, next/image can't optimise it
  return <img src={url} alt={record.title} className="h-full w-full object-contain" />;
}

/**
 * the full-screen viewer: the image, or the pdf in a frame, with download and close.
 *
 * @param props.record - what to show.
 * @param props.onClose - closes it.
 */
function RecordViewer({ record, onClose }: { record: DentalRecord; onClose: () => void }) {
  const { url, error } = useRecordUrl(record);

  useEffect(() => {
    // capture phase and stop, so esc only closes this and not the x-ray gallery under it
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 print:hidden" role="dialog" aria-modal="true" aria-label={record.title}>
      <div className="flex items-center gap-3 p-3 text-stone-100">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{record.title}</p>
          <p className="truncate text-xs text-stone-400">
            {formatDentalDate(record.date)} - {fileName(record)}
          </p>
        </div>
        {url && (
          <button type="button" onClick={() => saveBlobUrl(url, fileName(record))} className="rounded-lg bg-stone-100 px-3 py-2 text-sm font-semibold text-stone-900">
            Download
          </button>
        )}
        <button type="button" onClick={onClose} className="rounded-lg bg-stone-700 px-3 py-2 text-sm font-semibold">
          Close
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2" onClick={onClose}>
        {error && <p className="text-red-300">{error}</p>}
        {!error && !url && <p className="text-stone-400">loading...</p>}
        {url && <ViewerContent record={record} url={url} />}
      </div>
    </div>
  );
}

/**
 * the file itself in the viewer. clicks on it don't close the viewer.
 *
 * @param props.record - the record.
 * @param props.url - its blob url.
 */
function ViewerContent({ record, url }: { record: DentalRecord; url: string }) {
  const stop = (event: MouseEvent) => event.stopPropagation();
  if (isImageFile(record)) {
    // eslint-disable-next-line @next/next/no-img-element -- a private blob url, next/image can't optimise it
    return <img src={url} alt={record.title} onClick={stop} className="max-h-full max-w-full object-contain" />;
  }
  return <iframe src={url} title={record.title} onClick={stop} className="h-full w-full max-w-5xl rounded bg-white" />;
}
