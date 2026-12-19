"use client";

import { useState, type FormEvent } from "react";
import { adminRequest, errorMessage, jsonBody, type AdminFetch } from "@/app/admin/adminApi";
import { TAG_KINDS, type MusicMember } from "@/app/opium-den/libraryApi";
import { DEN_INPUT_CLASS, DenButton, DenField, PasswordInput } from "@/components/opium-den/DenForm";
import { usePoll } from "@/lib/usePoll";
import { ChipRow, NameForm, TEXT_BUTTON_CLASS } from "./libraryUi";
import { TAG_KIND_LABELS } from "./SongEditor";
import { useLibrary } from "./useMusicLibrary";

const MIN_PASSWORD_LENGTH = 8;
const MEMBERS_POLL_INTERVAL_MS = 60_000;
const SECTION_TITLE_CLASS = "text-2xl font-extrabold tracking-[-0.04em]";
const EMPTY_MEMBER = { name: "", username: "", password: "" };

/** runs a request and says how it went, for the little forms here. */
function useSaver(request: AdminFetch) {
  const [message, setMessage] = useState<string | null>(null);
  const save = async (path: string, failure: string, init: RequestInit, success: string): Promise<boolean> => {
    setMessage(null);
    try {
      await adminRequest(request, path, failure, init);
      setMessage(success);
      return true;
    } catch (err) {
      setMessage(errorMessage(err));
      return false;
    }
  };
  return { message, save };
}

function Message({ text }: { text: string | null }) {
  return text ? (
    <p role="status" className="mt-3 text-sm text-den-accent-soft">
      {text}
    </p>
  ) : null;
}

/** who can get in. admin only. */
function People() {
  const { request } = useLibrary();
  const { message, save } = useSaver(request);
  const [member, setMember] = useState(EMPTY_MEMBER);
  const { data: members, setData } = usePoll(
    async () => (await adminRequest<MusicMember[]>(request, "/music/members", "couldn't load who's in")) ?? [],
    MEMBERS_POLL_INTERVAL_MS
  );
  const refresh = async () => {
    const latest = await adminRequest<MusicMember[]>(request, "/music/members", "couldn't load who's in");
    setData(() => latest);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const added = await save("/music/members", "couldn't add them", jsonBody("POST", member), `added. send ${member.name} the username and password.`);
    if (!added) return;
    setMember(EMPTY_MEMBER);
    await refresh();
  };
  const change = async (id: number, update: { is_active?: boolean; password?: string }, success: string) => {
    if (await save(`/music/members/${id}`, "couldn't change that", jsonBody("PATCH", update), success)) await refresh();
  };

  return (
    <section>
      <h2 className={SECTION_TITLE_CLASS}>People</h2>
      <ul className="mt-2 divide-y divide-den-line">
        {members?.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center justify-between gap-x-5 py-2">
            <span className={person.is_active ? "" : "text-den-faint line-through"}>
              {person.name} <span className="font-den-mono text-[11px] text-den-muted">{person.is_admin ? "admin" : person.username}</span>
            </span>
            {!person.is_admin && (
              <span className="flex items-center gap-5">
                <NameForm
                  openLabel="New password"
                  placeholder="new password"
                  onSave={(password) => change(person.id, { password }, `password changed. send it to ${person.name}.`)}
                />
                <button
                  type="button"
                  onClick={() => change(person.id, { is_active: !person.is_active }, person.is_active ? "turned off" : "turned back on")}
                  className={TEXT_BUTTON_CLASS}
                >
                  {person.is_active ? "Turn off" : "Turn on"}
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-5 max-w-sm space-y-4">
        <h3 className="font-semibold">Let someone in</h3>
        <DenField label="Name" htmlFor="member-name">
          <input
            id="member-name"
            required
            maxLength={50}
            value={member.name}
            onChange={(event) => setMember({ ...member, name: event.target.value })}
            className={DEN_INPUT_CLASS}
          />
        </DenField>
        <DenField label="Username" htmlFor="member-username" hint="lowercase letters, numbers and dashes">
          <input
            id="member-username"
            required
            maxLength={50}
            pattern="[a-z0-9][a-z0-9\-]*"
            autoCapitalize="none"
            autoComplete="off"
            value={member.username}
            onChange={(event) => setMember({ ...member, username: event.target.value.toLowerCase() })}
            className={DEN_INPUT_CLASS}
          />
        </DenField>
        <DenField label="Password" htmlFor="member-password" hint="they can change it once they're in">
          <PasswordInput
            id="member-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            autoComplete="new-password"
            value={member.password}
            onChange={(event) => setMember({ ...member, password: event.target.value })}
          />
        </DenField>
        <DenButton>Add them</DenButton>
      </form>
      <Message text={message} />
    </section>
  );
}

/** taking tags away, off every song. admin only. */
function TagCleanup() {
  const { tags, songs, deleteTag } = useLibrary();
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  return (
    <section className="space-y-4">
      <h2 className={SECTION_TITLE_CLASS}>Delete tags</h2>
      {TAG_KINDS.map((kind) => (
        <ChipRow key={kind} label={TAG_KIND_LABELS[kind]}>
          {tags
            .filter((tag) => tag.kind === kind)
            .map((tag) => {
              const count = songs.filter((song) => song.tag_ids.includes(tag.id)).length;
              const confirming = confirmingId === tag.id;
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => (confirming ? deleteTag(tag.id) : setConfirmingId(tag.id))}
                  className="min-h-10 rounded-full border border-den-ink/30 px-3.5 text-sm transition-colors hover:border-den-accent"
                >
                  {confirming ? `delete ${tag.name}, off ${count} songs?` : `${tag.name} (${count})`}
                </button>
              );
            })}
        </ChipRow>
      ))}
    </section>
  );
}

function ChangePassword() {
  const { request } = useLibrary();
  const { message, save } = useSaver(request);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const body = jsonBody("PUT", { current_password: current, new_password: next });
    if (!(await save("/music/me/password", "couldn't change it", body, "password changed"))) return;
    setCurrent("");
    setNext("");
  };

  return (
    <form onSubmit={submit} className="max-w-sm space-y-4">
      <h2 className={SECTION_TITLE_CLASS}>Password</h2>
      <DenField label="Current password" htmlFor="current-password">
        <PasswordInput
          id="current-password"
          required
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        />
      </DenField>
      <DenField label="New password" htmlFor="new-password">
        <PasswordInput
          id="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
        />
      </DenField>
      <DenButton>Change it</DenButton>
      <Message text={message} />
    </form>
  );
}

/** people and tags for the admin, your password for everyone else, and logging out. */
export default function SettingsTab({ onLogout }: { onLogout: () => void }) {
  const { me } = useLibrary();
  return (
    <div className="space-y-12">
      {me.is_admin ? (
        <>
          <People />
          <TagCleanup />
        </>
      ) : (
        <ChangePassword />
      )}
      <button type="button" onClick={onLogout} className={TEXT_BUTTON_CLASS}>
        Log out
      </button>
    </div>
  );
}
