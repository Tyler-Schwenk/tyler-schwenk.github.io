"use client";

import { useState } from "react";
import {
  DJ_CHAT_PATH,
  djByline,
  djSetAudioUrl,
  djSetImagePath,
  djSetImageUrl,
  DJ_SETS_PATH,
  fetchDjStatus,
  type DjChatMessage,
  type DjLiveStream,
  type DjSet,
} from "@/app/opium-den/djApi";
import { usePoll } from "@/lib/usePoll";
import { adminRequest, errorMessage, jsonBody, useAdminData, useAdminFetch, type AdminData } from "./adminApi";
import DjAlertsPanel from "./DjAlertsPanel";
import DjGuestsPanel from "./DjGuestsPanel";
import RoomPhotosPanel from "./RoomPhotosPanel";
import { formatBytes, formatDate, formatDuration, plural } from "./format";
import { Badge, Button, Card, DropZone, FlashMessage, Muted, Toolbar, useFlash, useInputClass } from "./ui";

/**
 * The DJ admin page: live alerts (write an email to everyone who signed up and send it), the
 * set on air right now (give it a cover while it's going), the live room's recent chat,
 * to delete anything that shouldn't be there, and every set the live stream recorded,
 * which all show in the live section as soon as they end. Name, describe and cover the
 * keepers, delete the trainwrecks. Guest djs' sets are marked with their name, and guest
 * djs themselves (requests to approve, logins to turn off) have their own card. A guest
 * dj's set can be made private: then only that guest and the admin see it.
 *
 * The on air card and the set list are shared with the dj booth (/opium-den/live/booth), which
 * shows them for just that guest's sets. Both go through useAdminFetch, so they send
 * whichever login the page provides.
 */

// match the backend's limits (MAX_DJ_SET_*_LENGTH in schemas.py)
const DJ_SET_TITLE_MAX_LENGTH = 200;
const DJ_SET_DESCRIPTION_MAX_LENGTH = 5000;
// often enough to spot the stream starting without sitting on the refresh button
const STATUS_POLL_INTERVAL_MS = 10000;

/** What the card saves: the title and description, trimmed. Blank clears one. */
type DjSetEdit = { title: string; description: string };

/**
 * A set's cover: a preview, a picker to add or replace it (phone photos and HEIC are
 * fine, the backend converts them), and remove. Works on the set on air too.
 * @param props.setId - The set.
 * @param props.imageId - Its current cover, null for none.
 * @param props.accessKey - A private set's access key, so its preview loads; leave out for a public one.
 * @param props.onChange - Called with the new cover's id after an upload, or null after removing it.
 */
function DjSetCover({
  setId,
  imageId,
  accessKey,
  onChange,
}: {
  setId: number;
  imageId: number | null;
  accessKey?: string | null;
  onChange: (imageId: number | null) => void;
}) {
  const adminFetch = useAdminFetch();
  const [busy, setBusy] = useState(false);
  const [flash, showFlash] = useFlash();

  const upload = async (files: File[]) => {
    if (files.length === 0) return;
    const body = new FormData();
    body.append("file", files[0]);
    setBusy(true);
    try {
      const image = await adminRequest<{ id: number }>(adminFetch, djSetImagePath(setId), "couldn't upload the cover", {
        method: "PUT",
        body,
      });
      if (image) onChange(image.id);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  const remove = async () => {
    setBusy(true);
    try {
      await adminRequest(adminFetch, djSetImagePath(setId), "couldn't remove the cover", { method: "DELETE" });
      onChange(null);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        {imageId === null ? (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-den-bg text-xs text-den-faint">
            No cover
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={djSetImageUrl(setId, imageId, true, accessKey)} alt="Set cover" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <DropZone
            label={busy ? "Working..." : imageId === null ? "Add a cover" : "Replace the cover"}
            hint="Tap to pick, or drop one here"
            accept="image/*"
            onFiles={upload}
            disabled={busy}
          />
        </div>
      </div>
      {imageId !== null && (
        <Button size="sm" variant="danger" className="self-start" onClick={remove} disabled={busy}>
          Remove cover
        </Button>
      )}
      <FlashMessage flash={flash} />
    </div>
  );
}

/**
 * The sets being recorded right now, one card each (several djs can be on at once): when
 * each started, who's on, and its cover, so it can have one while it's still going (its
 * live room shows it). Title and description wait until it's finished and in the list below.
 * @param props.guestId - Only show this dj's set (their booth); leave out for every live set.
 */
export function OnAirCard({ guestId }: { guestId?: number }) {
  const { data: status } = usePoll(fetchDjStatus, STATUS_POLL_INTERVAL_MS);
  const recording = (status?.streams ?? []).filter(
    (stream) => stream.set_id !== null && (guestId === undefined || stream.dj?.id === guestId)
  );
  return (
    <>
      {recording.map((stream) => (
        <OnAirSetCard key={stream.room} stream={stream} showDj={guestId === undefined} />
      ))}
    </>
  );
}

/**
 * One live set's card for OnAirCard.
 * @param props.stream - The live stream, recording a set.
 * @param props.showDj - Name its dj (the admin's view, which has everyone's).
 */
function OnAirSetCard({ stream, showDj }: { stream: DjLiveStream; showDj: boolean }) {
  // what was just uploaded here, so it shows before the next status poll catches up
  const [changed, setChanged] = useState<{ setId: number; imageId: number | null } | null>(null);
  if (stream.set_id === null) return null;

  const setId = stream.set_id;
  const imageId = changed?.setId === setId ? changed.imageId : stream.image_id;
  const byline = djByline(stream.dj);
  return (
    <Card className="mb-4 flex flex-col gap-3 border-den-accent p-3">
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <Badge tone="orange">On air now</Badge>
        {byline && showDj && <Badge tone="grey">{byline}</Badge>}
        {stream.started_at && <span className="text-den-muted">since {formatDate(stream.started_at)}</span>}
      </div>
      <DjSetCover setId={setId} imageId={imageId} onChange={(id) => setChanged({ setId, imageId: id })} />
    </Card>
  );
}

/**
 * Who can see a guest dj's set, and the button that flips it. Tyler's own sets are
 * always public, so they don't get one.
 * @param props.isPrivate - Whether it's private now.
 * @param props.onChange - Makes it private (true) or public (false). Resolves once saved.
 */
function DjSetPrivacy({ isPrivate, onChange }: { isPrivate: boolean; onChange: (isPrivate: boolean) => Promise<void> }) {
  const [saving, setSaving] = useState(false);

  const flip = async () => {
    setSaving(true);
    await onChange(!isPrivate);
    setSaving(false);
  };

  return (
    <div className="flex items-center gap-2 text-xs text-den-muted">
      <span className="min-w-0 flex-1">
        {isPrivate
          ? "Private: only its DJ and Tyler can see or play it."
          : "Public: in the past sets and on its DJ's page."}
      </span>
      <Button size="sm" onClick={flip} disabled={saving}>
        {saving ? "Saving..." : isPrivate ? "Make public" : "Make private"}
      </Button>
    </div>
  );
}

/**
 * One set: its cover, title and description boxes, a player, who can see it (a guest's),
 * and delete.
 * @param props.set - The set.
 * @param props.showDj - Mark a guest's set with their name (the admin's list, which has everyone's).
 * @param props.onSave - Saves the title and description. Resolves once saved.
 * @param props.onPrivacyChange - Makes it private or public. Resolves once saved.
 * @param props.onCoverChange - Called with the new cover's id, or null once it's removed.
 * @param props.onDelete - Deletes it (after confirming).
 */
function DjSetCard({
  set,
  showDj,
  onSave,
  onPrivacyChange,
  onCoverChange,
  onDelete,
}: {
  set: DjSet;
  showDj: boolean;
  onSave: (edit: DjSetEdit) => Promise<void>;
  onPrivacyChange: (isPrivate: boolean) => Promise<void>;
  onCoverChange: (imageId: number | null) => void;
  onDelete: () => void;
}) {
  const inputClass = useInputClass();
  const [title, setTitle] = useState(set.title ?? "");
  const [description, setDescription] = useState(set.description ?? "");
  const [saving, setSaving] = useState(false);
  const changed = title.trim() !== (set.title ?? "") || description.trim() !== (set.description ?? "");
  const byline = showDj ? djByline(set.dj) : null;

  const save = async () => {
    setSaving(true);
    await onSave({ title: title.trim(), description: description.trim() });
    setSaving(false);
  };

  return (
    <Card className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-den-muted">
        <span>{formatDate(set.started_at)}</span>
        {byline && <Badge tone="orange">{byline}</Badge>}
        {set.is_private && <Badge tone="green">Private</Badge>}
        <Badge tone="grey">{formatDuration(set.duration_s)}</Badge>
        <Badge tone="grey">{formatBytes(set.size_bytes)}</Badge>
      </div>
      <DjSetCover setId={set.id} imageId={set.image_id ?? null} accessKey={set.access_key} onChange={onCoverChange} />
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (changed) save();
        }}
      >
        <input
          className={inputClass}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Untitled (shows the date)"
          maxLength={DJ_SET_TITLE_MAX_LENGTH}
          aria-label="Set title"
        />
        <textarea
          className={`${inputClass} min-h-24 resize-y`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Description: tracklist, vibe, what went wrong..."
          maxLength={DJ_SET_DESCRIPTION_MAX_LENGTH}
          aria-label="Set description"
        />
        <Button type="submit" size="sm" variant="primary" className="self-end" disabled={!changed || saving}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </form>
      <audio className="w-full" controls preload="none" src={djSetAudioUrl(set.id, set.access_key)} />
      {set.dj && <DjSetPrivacy isPrivate={Boolean(set.is_private)} onChange={onPrivacyChange} />}
      <Button size="sm" variant="danger" className="self-end" onClick={onDelete}>
        Delete
      </Button>
    </Card>
  );
}

/**
 * Every finished set, loaded with the page's login. One load shared by the list and
 * whatever needs to reload it (a sent alert relabels the live set).
 * @returns The sets, newest first, with reload and local patching.
 */
export function useDjSets(): AdminData<DjSet[]> {
  return useAdminData<DjSet[]>(DJ_SETS_PATH, "couldn't load DJ sets");
}

/**
 * The recorded sets as editable cards: title, description, cover, private or public (a
 * guest's), delete. The list comes with the page's login, so it has private sets too.
 * @param props.sets - From useDjSets.
 * @param props.guestId - Only this guest dj's sets (the guest page); leave out for everyone's, marked by dj.
 */
export function DjSetList({ sets, guestId }: { sets: AdminData<DjSet[]>; guestId?: number }) {
  const adminFetch = useAdminFetch();
  const [flash, showFlash] = useFlash();

  const patchSet = async (id: number, change: DjSetEdit | { is_private: boolean }, saved: string) => {
    try {
      const updated = await adminRequest<DjSet>(
        adminFetch,
        `${DJ_SETS_PATH}/${id}`,
        "couldn't save the set",
        jsonBody("PATCH", change)
      );
      if (!updated) return;
      sets.setData((current) => current?.map((set) => (set.id === id ? updated : set)) ?? null);
      showFlash("success", saved);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
  };

  const deleteSet = async (id: number) => {
    if (!window.confirm("Delete this set and its recording? This can't be undone.")) return;
    try {
      await adminRequest(adminFetch, `${DJ_SETS_PATH}/${id}`, "couldn't delete the set", { method: "DELETE" });
      sets.setData((current) => current?.filter((set) => set.id !== id) ?? null);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
  };

  const setCover = (id: number, imageId: number | null) => {
    sets.setData((current) => current?.map((set) => (set.id === id ? { ...set, image_id: imageId } : set)) ?? null);
  };

  if (!sets.data) return <Muted>{sets.error ?? "Loading DJ sets..."}</Muted>;
  const shown = guestId === undefined ? sets.data : sets.data.filter((set) => set.dj?.id === guestId);

  return (
    <div>
      <Toolbar summary={plural(shown.length, "set")}>
        <Button size="sm" onClick={sets.reload}>
          Refresh
        </Button>
      </Toolbar>
      <FlashMessage flash={flash} />
      {shown.length === 0 && <Muted>No sets yet. They show up here when a live stream ends.</Muted>}
      <div className="grid gap-2 md:grid-cols-2">
        {shown.map((set) => (
          <DjSetCard
            key={set.id}
            set={set}
            showDj={guestId === undefined}
            onSave={(edit) => patchSet(set.id, edit, "Saved.")}
            onPrivacyChange={(isPrivate) =>
              patchSet(set.id, { is_private: isPrivate }, isPrivate ? "It's private now." : "It's public now.")
            }
            onCoverChange={(imageId) => setCover(set.id, imageId)}
            onDelete={() => deleteSet(set.id)}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The live room's recent chat (the same last few hours the room shows), newest at the
 * bottom, with delete on each message. Deleted messages vanish from the room on its
 * next poll.
 */
function ChatModeration() {
  const adminFetch = useAdminFetch();
  const chat = useAdminData<DjChatMessage[]>(DJ_CHAT_PATH, "couldn't load the chat");
  const [flash, showFlash] = useFlash();

  const deleteMessage = async (id: number) => {
    try {
      await adminRequest(adminFetch, `${DJ_CHAT_PATH}/${id}`, "couldn't delete the message", { method: "DELETE" });
      chat.setData((current) => current?.filter((message) => message.id !== id) ?? null);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
  };

  return (
    <Card className="mb-4 p-3">
      <Toolbar summary={`Live room chat: ${plural(chat.data?.length ?? 0, "message")}`}>
        <Button size="sm" onClick={chat.reload}>
          Refresh
        </Button>
      </Toolbar>
      <FlashMessage flash={flash} />
      {!chat.data && <Muted>{chat.error ?? "Loading the chat..."}</Muted>}
      {chat.data?.length === 0 && <Muted>Nothing said in the last few hours.</Muted>}
      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
        {chat.data?.map((message) => (
          <li key={message.id} className="flex items-start gap-2 text-sm">
            <span className="min-w-0 flex-1 break-words">
              <span className="font-semibold text-den-ink">{message.nickname}</span>{" "}
              <span className="text-den-muted">{message.content}</span>{" "}
              <span className="text-xs text-den-faint">{formatDate(message.created_at)}</span>
            </span>
            <Button size="sm" variant="danger" onClick={() => deleteMessage(message.id)}>
              Delete
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * The DJ admin page.
 */
export default function DjSetsTab() {
  const sets = useDjSets();
  return (
    <div>
      <OnAirCard />
      <DjAlertsPanel onLabelledSet={sets.reload} />
      <DjGuestsPanel />
      <ChatModeration />
      <RoomPhotosPanel />
      <DjSetList sets={sets} />
    </div>
  );
}
