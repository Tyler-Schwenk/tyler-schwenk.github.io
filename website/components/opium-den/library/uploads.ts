import { unzip, type Unzipped } from "fflate";
import { errorMessage, type AdminFetch } from "@/app/admin/adminApi";
import { MAX_UPLOAD_BYTES } from "@/app/opium-den/libraryApi";
import { ensureOk, failureReason, HTTP_CONFLICT } from "@/lib/http";

const SONG_PATTERN = /\.(mp3|flac|m4a|ogg|opus|wav|aiff?)$/i;
const ZIP_PATTERN = /\.zip$/i;
const BYTES_PER_MB = 1_000_000;

/** what to do when the library's already got the song. */
export type OnDuplicate = "refuse" | "replace" | "keep";

/** whether a path's a song we can take. macs put a ._ file next to each real one. */
export function isSongPath(path: string): boolean {
  const name = path.split("/").at(-1) ?? "";
  return SONG_PATTERN.test(name) && !name.startsWith("._");
}

async function unzipSongs(zip: File): Promise<File[]> {
  const bytes = new Uint8Array(await zip.arrayBuffer());
  const entries = await new Promise<Unzipped>((resolve, reject) =>
    unzip(bytes, { filter: (entry) => isSongPath(entry.name) }, (err, data) =>
      err ? reject(new Error(`couldn't open ${zip.name} (${err.message}). unpack it and pick the songs instead.`)) : resolve(data)
    )
  );
  return Object.entries(entries).map(([path, data]) => new File([data as BlobPart], path.split("/").at(-1) ?? path));
}

/**
 * the songs in what was picked, with zips opened up. that's done here so a whole album
 * isn't one upload too big for cloudflare.
 */
export async function readSongFiles(files: File[]): Promise<File[]> {
  const songs: File[] = [];
  for (const file of files) {
    if (ZIP_PATTERN.test(file.name)) songs.push(...(await unzipSongs(file)));
    else if (isSongPath(file.name)) songs.push(file);
  }
  return songs;
}

/** sends one song up, and says how it went. never throws. */
export async function uploadSong(
  request: AdminFetch,
  file: File,
  onDuplicate: OnDuplicate
): Promise<{ status: "added" | "duplicate" | "failed"; note: string | null }> {
  if (file.size > MAX_UPLOAD_BYTES) {
    return { status: "failed", note: `over ${MAX_UPLOAD_BYTES / BYTES_PER_MB} MB, the most that fits through. a flac or mp3 of it is smaller.` };
  }
  const body = new FormData();
  body.append("file", file);
  body.append("on_duplicate", onDuplicate);
  try {
    const res = await request("/music/songs", { method: "POST", body });
    if (res.status === HTTP_CONFLICT) return { status: "duplicate", note: await failureReason(res) };
    await ensureOk(res, "couldn't add it");
    return { status: "added", note: null };
  } catch (err) {
    return { status: "failed", note: errorMessage(err) };
  }
}
