"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { adminRequest, errorMessage, jsonBody } from "@/app/admin/adminApi";
import { type MusicDownload } from "@/app/opium-den/libraryApi";
import { DEN_INPUT_CLASS, DenButton } from "@/components/opium-den/DenForm";
import { usePoll } from "@/lib/usePoll";
import { TEXT_BUTTON_CLASS } from "./libraryUi";
import { readSongFiles, uploadSong, type OnDuplicate } from "./uploads";
import { useLibrary } from "./useMusicLibrary";

const DOWNLOADS_POLL_INTERVAL_MS = 4000;

function downloadStatus(download: MusicDownload): string {
  const got = download.added + download.already_had + download.failures.length;
  switch (download.status) {
    case "queued":
      return "waiting its turn";
    case "running":
      return download.total === 0 ? "reading the list" : `${got} of ${download.total}`;
    case "done":
      return `done: ${download.added} added, ${download.already_had} already here`;
    case "cancelled":
      return `cancelled after ${got} of ${download.total}`;
    case "failed":
      return `stopped after ${got} of ${download.total}`;
  }
}

/** one pasted link, how far it's got, and the songs it couldn't get. */
function DownloadRow({ download, canRemove, onRemove }: { download: MusicDownload; canRemove: boolean; onRemove: () => void }) {
  const unfinished = download.status === "queued" || download.status === "running";
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 truncate font-medium">{download.name ?? download.url.replace("https://open.spotify.com/", "")}</span>
        {canRemove && (
          <button type="button" onClick={onRemove} className={`${TEXT_BUTTON_CLASS} shrink-0 p-1`}>
            {unfinished ? "Cancel" : "Clear"}
          </button>
        )}
      </div>
      <p className="font-den-mono text-[11px] uppercase text-den-muted">
        {downloadStatus(download)} · {download.member.name}
      </p>
      {download.error && <p className="mt-1 text-sm text-den-accent-soft">{download.error}</p>}
      {download.failures.length > 0 && (
        <details className="mt-1">
          <summary className={`${TEXT_BUTTON_CLASS} cursor-pointer`}>{download.failures.length} couldn&apos;t be found</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {download.failures.map((failure, index) => (
              <li key={index}>
                {failure.artist} - {failure.title}
                <span className="block text-xs text-den-muted">{failure.reason}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/** pasting spotify links, and how each one's going. */
function SpotifyDownloads() {
  const { me, request, reload } = useLibrary();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { data: downloads, setData, error: pollError } = usePoll(
    async () => (await adminRequest<MusicDownload[]>(request, "/music/downloads", "couldn't load the downloads")) ?? [],
    DOWNLOADS_POLL_INTERVAL_MS
  );

  // new songs show up in the library as they land
  const addedCount = downloads?.reduce((sum, download) => sum + download.added, 0);
  const seenCountRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (seenCountRef.current !== undefined && addedCount !== seenCountRef.current) reload();
    seenCountRef.current = addedCount;
  }, [addedCount, reload]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      const added = await adminRequest<MusicDownload>(request, "/music/downloads", "couldn't start it", jsonBody("POST", { url }));
      if (added) setData((current) => [added, ...(current ?? [])]);
      setUrl("");
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const remove = async (download: MusicDownload) => {
    try {
      await adminRequest(request, `/music/downloads/${download.id}`, "couldn't remove it", { method: "DELETE" });
      setData((current) => current?.filter((other) => other.id !== download.id) ?? null);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <section>
      <h2 className="text-2xl font-extrabold tracking-[-0.04em]">From Spotify</h2>
      <p className="mt-1 text-sm text-den-muted">
        A public playlist, album or song. It skips what&apos;s already here, and a playlist comes in as a playlist. Paste the same one again
        later to get what&apos;s new on it.
      </p>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="url"
          required
          aria-label="Spotify link"
          placeholder="https://open.spotify.com/playlist/..."
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          className={DEN_INPUT_CLASS}
        />
        <DenButton>Get&nbsp;it</DenButton>
      </form>
      {(error ?? pollError) && (
        <p role="alert" className="mt-2 text-sm text-den-accent-soft">
          {error ?? pollError}
        </p>
      )}
      <ul className="mt-3 divide-y divide-den-line">
        {downloads?.map((download) => (
          <DownloadRow
            key={download.id}
            download={download}
            canRemove={me.is_admin || download.member.id === me.id}
            onRemove={() => remove(download)}
          />
        ))}
      </ul>
    </section>
  );
}

/** a file on its way in. `file` stays around so a duplicate can be sent again. */
type Upload = { id: string; file: File; status: "waiting" | "sending" | "added" | "duplicate" | "failed"; note: string | null };

/** picking files, one at a time up to the pi, and what to do about ones we've already got. */
function Uploads() {
  const { request, reload } = useLibrary();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (id: string, change: Partial<Upload>) =>
    setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, ...change } : upload)));

  const send = async (upload: Upload, onDuplicate: OnDuplicate) => {
    update(upload.id, { status: "sending", note: null });
    const result = await uploadSong(request, upload.file, onDuplicate);
    update(upload.id, result);
  };

  const pick = async (files: File[]) => {
    setBusy(true);
    setError(null);
    try {
      const songs = await readSongFiles(files);
      if (songs.length === 0) setError("no songs in there. mp3, flac, m4a, ogg, wav and aiff work, or a zip of them.");
      const added = songs.map((file): Upload => ({ id: crypto.randomUUID(), file, status: "waiting", note: null }));
      setUploads((current) => [...added, ...current]);
      for (const upload of added) await send(upload, "refuse");
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
    reload();
  };

  const resend = async (upload: Upload, onDuplicate: OnDuplicate) => {
    await send(upload, onDuplicate);
    reload();
  };

  return (
    <section>
      <h2 className="text-2xl font-extrabold tracking-[-0.04em]">From files</h2>
      <p className="mt-1 text-sm text-den-muted">
        Songs from Bandcamp or anywhere else. A zip works too, no need to unpack it. Keep this page open while they go up.
      </p>
      <label className="mt-4 block cursor-pointer border border-dashed border-den-ink bg-den-raised p-6 text-center font-semibold transition-colors focus-within:border-den-accent hover:border-den-accent">
        {busy ? "Sending..." : "Pick songs or a zip"}
        <input
          type="file"
          multiple
          disabled={busy}
          accept="audio/*,.mp3,.flac,.m4a,.ogg,.opus,.wav,.aif,.aiff,.zip"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            // so picking the same file again still counts as a change
            event.target.value = "";
            pick(files);
          }}
          className="sr-only"
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-den-accent-soft">
          {error}
        </p>
      )}
      <ul className="mt-3 divide-y divide-den-line">
        {uploads.map((upload) => (
          <li key={upload.id} className="py-2">
            <div className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 truncate">{upload.file.name}</span>
              <span className="shrink-0 font-den-mono text-[11px] uppercase text-den-muted">{upload.status}</span>
            </div>
            {upload.note && <p className="text-sm text-den-accent-soft">{upload.note}</p>}
            {upload.status === "duplicate" && (
              <div className="flex gap-5 py-1">
                <button type="button" onClick={() => resend(upload, "replace")} className={TEXT_BUTTON_CLASS}>
                  Use this file instead
                </button>
                <button type="button" onClick={() => resend(upload, "keep")} className={TEXT_BUTTON_CLASS}>
                  Keep both
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** getting music in: spotify links and files. */
export default function AddTab() {
  return (
    <div className="space-y-12">
      <SpotifyDownloads />
      <Uploads />
    </div>
  );
}
