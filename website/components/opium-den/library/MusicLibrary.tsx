"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { ADMIN_TOKEN_STORAGE_KEY, createAdminFetch, type AdminFetch } from "@/app/admin/adminApi";
import { MUSIC_LOGIN_PATH, MUSIC_TOKEN_STORAGE_KEY } from "@/app/opium-den/libraryApi";
import { DEN_INPUT_CLASS, DenButton, DenField, DenTabs, PasswordInput, tabPanelProps, type DenTab } from "@/components/opium-den/DenForm";
import { useDenPlayer } from "@/components/opium-den/DenPlayerProvider";
import { PlayerProgress } from "@/components/opium-den/PlayerControls";
import SetArt from "@/components/opium-den/SetArt";
import { useAdminAuth } from "@/lib/useAdminAuth";
import AddTab from "./AddTab";
import { MixTab, PlaylistsTab, SongsTab } from "./LibraryTabs";
import { TEXT_BUTTON_CLASS } from "./libraryUi";
import SettingsTab from "./SettingsTab";
import SongEditor from "./SongEditor";
import { MusicLibraryContext, useMusicLibrary } from "./useMusicLibrary";

type TabId = "mix" | "songs" | "playlists" | "add" | "settings";

const TABS: DenTab<TabId>[] = [
  { id: "mix", label: "Mix" },
  { id: "songs", label: "Songs" },
  { id: "playlists", label: "Playlists" },
  { id: "add", label: "Add" },
  { id: "settings", label: "Settings" },
];
const TABS_ID_PREFIX = "library";

/** the admin's email and password work here too: an @ in the username means that login. */
function LibraryLogin({
  loginMember,
  loginAdmin,
}: {
  loginMember: (username: string, password: string) => Promise<string | null>;
  loginAdmin: (email: string, password: string) => Promise<string | null>;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const login = username.includes("@") ? loginAdmin : loginMember;
    setError(await login(username.trim(), password));
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="mt-8 max-w-sm space-y-5">
      <DenField label="Username" htmlFor="library-username">
        <input
          id="library-username"
          required
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          className={DEN_INPUT_CLASS}
        />
      </DenField>
      <DenField label="Password" htmlFor="library-password" error={error}>
        <PasswordInput
          id="library-password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </DenField>
      <DenButton disabled={busy}>{busy ? "Logging in..." : "Log in"}</DenButton>
    </form>
  );
}

/** the song that's on, with a seek bar (the phone's player bar hasn't got one) and its tags. */
function NowPlaying() {
  const player = useDenPlayer();
  const [editing, setEditing] = useState(false);
  const closeEditor = useCallback(() => setEditing(false), []);
  const { track, queue } = player;
  if (track?.songId === undefined) return null;
  const left = queue.length - 1 - queue.findIndex((queued) => queued.id === track.id);
  return (
    <section aria-label="Now playing" className="mt-6 border border-den-ink bg-den-raised p-3">
      <div className="flex items-center gap-3">
        <SetArt src={track.artSrc} className="h-16 w-16" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{track.title}</p>
          <p className="truncate text-sm text-den-muted">{track.subtitle}</p>
          <p className="font-den-mono text-[11px] uppercase text-den-faint">{left > 0 ? `${left} more after this` : "last one"}</p>
        </div>
        <button type="button" onClick={() => setEditing(true)} className={`${TEXT_BUTTON_CLASS} p-3`}>
          Tags
        </button>
      </div>
      <div className="mt-2">
        <PlayerProgress player={player} />
      </div>
      {editing && <SongEditor songIds={[track.songId]} onClose={closeEditor} />}
    </section>
  );
}

function LibraryContent({ request, onLogout }: { request: AdminFetch; onLogout: () => void }) {
  const { library, loadError } = useMusicLibrary(request);
  const [tab, setTab] = useState<TabId>("mix");

  if (!library) {
    return (
      <p role="status" className="mt-8 text-sm text-den-muted">
        {loadError ?? "Loading the library..."}
      </p>
    );
  }
  const problem = library.notice ?? loadError;
  return (
    <MusicLibraryContext.Provider value={library}>
      <NowPlaying />
      {problem && (
        <p role="alert" className="mt-4 border border-den-accent p-3 text-sm text-den-accent-soft">
          {problem}
        </p>
      )}
      <DenTabs tabs={TABS} value={tab} onChange={setTab} idPrefix={TABS_ID_PREFIX} label="Library" className="mt-8" />
      {/* they all stay mounted, so a mix or an upload survives a look at another tab */}
      {TABS.map(({ id }) => (
        <div key={id} {...tabPanelProps(TABS_ID_PREFIX, id)} hidden={id !== tab} className="mt-6 outline-none">
          {id === "mix" && <MixTab />}
          {id === "songs" && <SongsTab />}
          {id === "playlists" && <PlaylistsTab />}
          {id === "add" && <AddTab />}
          {id === "settings" && <SettingsTab onLogout={onLogout} />}
        </div>
      ))}
    </MusicLibraryContext.Provider>
  );
}

/**
 * the music library (/opium-den/library): everything we've got, mixed by mood, for tyler
 * and the few people he's let in. it plays through the den's shared player. see
 * website/docs/MUSIC_LIBRARY.md.
 */
export default function MusicLibrary() {
  const admin = useAdminAuth(ADMIN_TOKEN_STORAGE_KEY);
  const member = useAdminAuth(MUSIC_TOKEN_STORAGE_KEY, MUSIC_LOGIN_PATH);
  const auth = admin.token ? admin : member;
  const { token, logout } = auth;
  const request = useMemo(() => (token ? createAdminFetch(token, logout) : null), [token, logout]);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
      <div className="border-b border-den-ink pb-2.5 font-den-mono text-[11px] uppercase">
        <Link href="/opium-den" className="transition-colors hover:text-den-accent-soft">
          &larr; Opium Den
        </Link>
      </div>
      <h1 className="mt-8 text-[2.5rem] font-extrabold leading-none tracking-[-0.045em] sm:text-6xl">
        The library<span className="text-den-accent">.</span>
      </h1>
      {admin.ready && member.ready && !request && <LibraryLogin loginMember={member.login} loginAdmin={admin.login} />}
      {request && <LibraryContent request={request} onLogout={logout} />}
    </main>
  );
}
