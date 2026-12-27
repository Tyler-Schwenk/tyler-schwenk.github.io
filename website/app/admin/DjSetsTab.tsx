"use client";

import { useState, type FormEvent } from "react";
import {
  DJ_CHAT_PATH,
  djByline,
  djSetImagePath,
  djSetImageUrl,
  djSetTitle,
  djSetCoDjPath,
  djSetTrack,
  DJ_SETS_PATH,
  fetchDjProfiles,
  fetchDjStatus,
  isDjOn,
  type DjChatMessage,
  type DjGuest,
  type DjLiveStream,
  type DjSet,
} from "@/app/opium-den/djApi";
import CoverPicker from "@/components/opium-den/CoverPicker";
import { useDenPlayer } from "@/components/opium-den/DenPlayerProvider";
import { PlayerProgress } from "@/components/opium-den/PlayerControls";
import { PauseIcon, PlayIcon, SpinnerIcon } from "@/components/opium-den/playerIcons";
import { usePoll } from "@/lib/usePoll";
import { adminRequest, errorMessage, jsonBody, useAdminData, useAdminFetch, type AdminData } from "./adminApi";
import DjAlertsPanel from "./DjAlertsPanel";
import DjGuestsPanel from "./DjGuestsPanel";
import DjSetTrimmer from "./DjSetTrimmer";
import ReportsPanel from "./ReportsPanel";
import RoomPhotosPanel from "./RoomPhotosPanel";
import SetDjsEditor from "./SetDjsEditor";
import { formatBytes, formatDate, formatDuration, plural } from "./format";
import { Badge, Button, Card, FlashMessage, Muted, Toolbar, useFlash, useInputClass } from "./ui";

/**
 * The DJ admin page: live alerts (write an email to everyone who signed up and send it), the
 * set on air right now (give it a cover while it's going), the live room's recent chat,
 * to delete anything that shouldn't be there, and every set the live stream recorded,
 * which all show in the live section as soon as they end. Name, describe and cover the
 * keepers, delete the trainwrecks. Guest djs' sets are marked with their name, and guest
 * djs themselves (requests to approve, logins to turn off) have their own card. A guest
 * dj's set can be made private: then only its djs and the admin see it. Other djs who
 * played one (a b2b off one pair of decks) can be added to it, live or after.
 *
 * The on air card and the set list are shared with the dj booth (opiumden.live/booth), which
 * shows them for just that guest's sets. Both go through useAdminFetch, so they send
 * whichever login the page provides.
 */

// match the backend's limits (MAX_DJ_SET_*_LENGTH in schemas.py)
const DJ_SET_TITLE_MAX_LENGTH = 200;
const DJ_SET_DESCRIPTION_MAX_LENGTH = 5000;
// often enough to spot the stream starting without sitting on the refresh button
const STATUS_POLL_INTERVAL_MS = 10000;
// the dj list only changes when someone's approved, so once in a while is plenty
const DJ_LIST_POLL_INTERVAL_MS = 300000;

/** What the card saves: the title and description, trimmed. Blank clears one. */
type DjSetEdit = { title: string; description: string };

/**
 * A set's cover as a tile you click (or drop an image on) to add or replace, with a
 * small Remove under it once there's one. Phone photos and HEIC are fine, the backend
 * converts them. Works on the set on air too.
 * @param props.setId - The set.
 * @param props.imageId - Its current cover, null for none.
 * @param props.accessKey - A private set's access key, so its preview loads; leave out for a public one.
 * @param props.onChange - Called with the new cover's id after an upload, or null after removing it.
 * @param props.onError - Called with what went wrong, for the card to show.
 */
function DjSetCover({
  setId,
  imageId,
  accessKey,
  onChange,
  onError,
}: {
  setId: number;
  imageId: number | null;
  accessKey?: string | null;
  onChange: (imageId: number | null) => void;
  onError: (message: string) => void;
}) {
  const adminFetch = useAdminFetch();
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    setBusy(true);
    try {
      const image = await adminRequest<{ id: number }>(adminFetch, djSetImagePath(setId), "couldn't upload the cover", {
        method: "PUT",
        body,
      });
      if (image) onChange(image.id);
    } catch (err) {
      onError(errorMessage(err));
    }
    setBusy(false);
  };

  const remove = async () => {
    setBusy(true);
    try {
      await adminRequest(adminFetch, djSetImagePath(setId), "couldn't remove the cover", { method: "DELETE" });
      onChange(null);
    } catch (err) {
      onError(errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <CoverPicker
        src={imageId === null ? null : djSetImageUrl(setId, imageId, true, accessKey)}
        label="set cover"
        onFile={upload}
        busy={busy}
      />
      {imageId !== null && (
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          className="font-den-mono text-[10px] uppercase text-den-muted transition-colors hover:text-den-accent-soft disabled:opacity-40"
        >
          Remove
        </button>
      )}
    </div>
  );
}

/**
 * The sets being recorded right now, one card each (several djs can be on at once): when
 * each started, who's on, its cover and who else is playing, so it can have them while
 * it's still going (its live room shows them). Title and description wait until it's finished and in the list below.
 * @param props.guestId - Only show the live sets this dj's on (their booth); leave out for every one. One they were added to only lets them take themselves off.
 */
export function OnAirCard({ guestId }: { guestId?: number }) {
  const { data: status } = usePoll(fetchDjStatus, STATUS_POLL_INTERVAL_MS);
  const { data: djs } = usePoll(fetchDjProfiles, DJ_LIST_POLL_INTERVAL_MS);
  const recording = (status?.streams ?? []).filter(
    (stream) => stream.set_id !== null && (guestId === undefined || isDjOn(stream, guestId))
  );
  return (
    <>
      {recording.map((stream) =>
        guestId === undefined || stream.dj?.id === guestId ? (
          <OnAirSetCard key={stream.room} stream={stream} showDj={guestId === undefined} djs={djs} />
        ) : (
          <JoinedOnAirCard key={stream.room} stream={stream} guestId={guestId} />
        )
      )}
    </>
  );
}

/**
 * One live set's card for OnAirCard.
 * @param props.stream - The live stream, recording a set.
 * @param props.showDj - Name its djs (the admin's view, which has everyone's).
 * @param props.djs - Every DJ on the site, to add one who's playing too (null while loading).
 */
function OnAirSetCard({ stream, showDj, djs }: { stream: DjLiveStream; showDj: boolean; djs: DjGuest[] | null }) {
  // what was just uploaded here, so it shows before the next status poll catches up
  const [changed, setChanged] = useState<{ setId: number; imageId: number | null } | null>(null);
  const [changedDjs, setChangedDjs] = useState<{ setId: number; coDjs: DjGuest[] } | null>(null);
  const [flash, showFlash] = useFlash();
  if (stream.set_id === null) return null;

  const setId = stream.set_id;
  const imageId = changed?.setId === setId ? changed.imageId : stream.image_id;
  const coDjs = changedDjs?.setId === setId ? changedDjs.coDjs : (stream.co_djs ?? []);
  const byline = djByline({ dj: stream.dj, co_djs: coDjs });
  return (
    <Card className="mb-4 flex flex-col gap-3 border-den-accent p-3">
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <Badge tone="orange">On air now</Badge>
        {byline && showDj && <Badge tone="grey">{byline}</Badge>}
        {stream.started_at && <span className="text-den-muted">since {formatDate(stream.started_at)}</span>}
      </div>
      <div className="flex items-center gap-3">
        <DjSetCover
          setId={setId}
          imageId={imageId}
          onChange={(id) => setChanged({ setId, imageId: id })}
          onError={(message) => showFlash("error", message)}
        />
        <p className="text-sm text-den-muted">Tap the cover to give the live set one. It shows in its room while it plays.</p>
      </div>
      {stream.dj && (
        <SetDjsEditor
          setId={setId}
          ownerId={stream.dj.id}
          coDjs={coDjs}
          djs={djs}
          onChange={(added) => setChangedDjs({ setId, coDjs: added })}
          onError={(message) => showFlash("error", message)}
        />
      )}
      <FlashMessage flash={flash} />
    </Card>
  );
}

/**
 * Takes the logged-in DJ off a set someone else added them to.
 * @param props.setId - The set.
 * @param props.guestId - The logged-in DJ.
 * @param props.onLeft - Called with the DJs still added to it.
 * @param props.onError - Called with what went wrong.
 */
function LeaveSetButton({
  setId,
  guestId,
  onLeft,
  onError,
}: {
  setId: number;
  guestId: number;
  onLeft: (coDjs: DjGuest[]) => void;
  onError: (message: string) => void;
}) {
  const adminFetch = useAdminFetch();
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    setBusy(true);
    try {
      const left = await adminRequest<DjGuest[]>(adminFetch, djSetCoDjPath(setId, guestId), "couldn't take you off the set", {
        method: "DELETE",
      });
      if (left) onLeft(left);
    } catch (err) {
      onError(errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <Button size="sm" onClick={leave} disabled={busy}>
      {busy ? "Taking you off..." : "Take me off"}
    </Button>
  );
}

/**
 * A live set someone else added the logged-in DJ to, with a way off it.
 * @param props.stream - The live stream, recording a set.
 * @param props.guestId - The logged-in DJ.
 */
function JoinedOnAirCard({ stream, guestId }: { stream: DjLiveStream; guestId: number }) {
  // the set they just left, so the card goes before the next status poll catches up
  const [leftSetId, setLeftSetId] = useState<number | null>(null);
  const [flash, showFlash] = useFlash();
  if (stream.set_id === null || stream.set_id === leftSetId) return null;

  const setId = stream.set_id;
  return (
    <Card className="mb-4 flex flex-col gap-3 border-den-accent p-3">
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <Badge tone="orange">On air now</Badge>
        <Badge tone="grey">{djByline(stream)}</Badge>
        <span className="min-w-0 flex-1 text-den-muted">You&apos;ve been added to this set.</span>
        <LeaveSetButton
          setId={setId}
          guestId={guestId}
          onLeft={() => setLeftSetId(setId)}
          onError={(message) => showFlash("error", message)}
        />
      </div>
      <FlashMessage flash={flash} />
    </Card>
  );
}

/**
 * A set's play button and time, through the site's one player (so the bar, the lock
 * screen and the rest of the den agree on what's playing). Until it's the one loaded it
 * shows the set's length; once it is, the seek bar with elapsed and total.
 * @param props.set - The set.
 */
function DjSetPlayer({ set }: { set: DjSet }) {
  const player = useDenPlayer();
  const track = djSetTrack(set);
  const current = player.track?.id === track.id;
  const icon =
    current && player.loading ? (
      <SpinnerIcon className="h-4 w-4" />
    ) : current && player.playing ? (
      <PauseIcon className="h-4 w-4" />
    ) : (
      <PlayIcon className="h-4 w-4" />
    );

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => player.toggle(track)}
        aria-label={current && player.playing ? "Pause" : "Play"}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-den-accent text-white transition hover:brightness-110 active:scale-95"
      >
        {icon}
      </button>
      {current ? (
        <div className="min-w-0 flex-1">
          <PlayerProgress player={player} />
        </div>
      ) : (
        <span className="font-den-mono text-[11px] tabular-nums text-den-muted">{formatDuration(set.duration_s)}</span>
      )}
    </div>
  );
}

/**
 * The card's footer: who can see it (a guest's set; Tyler's are always public) with the
 * button that flips it, Trim, and Delete, all on one line. Delete asks in place first.
 * @param props.isPrivate - Whether it's private now, or null for a set that can't be (Tyler's).
 * @param props.onPrivacyChange - Makes it private (true) or public (false). Resolves once saved.
 * @param props.onTrim - Opens the trimmer.
 * @param props.onDelete - Deletes it.
 */
function DjSetFooter({
  isPrivate,
  onPrivacyChange,
  onTrim,
  onDelete,
}: {
  isPrivate: boolean | null;
  onPrivacyChange: (isPrivate: boolean) => Promise<void>;
  onTrim: () => void;
  onDelete: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const flip = async () => {
    if (isPrivate === null) return;
    setSaving(true);
    await onPrivacyChange(!isPrivate);
    setSaving(false);
  };

  if (confirming) {
    return (
      <div
        role="group"
        aria-label="Confirm delete"
        className="flex flex-wrap items-center gap-2 border-t border-den-line pt-3 text-xs"
      >
        <span className="min-w-0 flex-1 text-den-accent-soft">Delete this set and its recording for good?</span>
        <Button size="sm" variant="quiet" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
        <Button size="sm" variant="danger" onClick={onDelete}>
          Delete it
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-den-line pt-3 text-xs text-den-muted">
      <span className="min-w-0 flex-1">
        {isPrivate === null
          ? "Public: in the archive."
          : isPrivate
            ? "Private: only its DJs and Tyler can see or play it."
            : "Public: in the archive and on its DJs' pages."}
      </span>
      {isPrivate !== null && (
        <Button size="sm" onClick={flip} disabled={saving}>
          {saving ? "Saving..." : isPrivate ? "Make public" : "Make private"}
        </Button>
      )}
      <Button size="sm" onClick={onTrim}>
        Trim
      </Button>
      <Button size="sm" variant="danger" onClick={() => setConfirming(true)}>
        Delete
      </Button>
    </div>
  );
}

/**
 * One set: its cover (click to change), when it was, its title and a player beside it,
 * the description under them, then who can see it, trim and delete along the bottom. Save
 * shows up once the title or description's changed. Trim swaps the footer for the trimmer.
 * @param props.set - The set.
 * @param props.showDj - Mark a guest's set with their name and show its size (the admin's list, which has everyone's).
 * @param props.onSave - Saves the title and description. Resolves once saved.
 * @param props.onPrivacyChange - Makes it private or public. Resolves once saved.
 * @param props.onCoverChange - Called with the new cover's id, or null once it's removed.
 * @param props.djs - Every DJ on the site, to add one who played it too (null while loading).
 * @param props.onCoDjsChange - Called with the DJs added to it, after one's added or removed.
 * @param props.onTrimmed - Called with the set once it's been trimmed.
 * @param props.onDelete - Deletes it (the footer's already confirmed).
 * @param props.onError - Called with what went wrong with the cover or a trim, for the list to show.
 */
function DjSetCard({
  set,
  showDj,
  onSave,
  onPrivacyChange,
  onCoverChange,
  djs,
  onCoDjsChange,
  onTrimmed,
  onDelete,
  onError,
}: {
  set: DjSet;
  showDj: boolean;
  onSave: (edit: DjSetEdit) => Promise<void>;
  onPrivacyChange: (isPrivate: boolean) => Promise<void>;
  onCoverChange: (imageId: number | null) => void;
  djs: DjGuest[] | null;
  onCoDjsChange: (coDjs: DjGuest[]) => void;
  onTrimmed: (set: DjSet) => void;
  onDelete: () => void;
  onError: (message: string) => void;
}) {
  const inputClass = useInputClass();
  const [trimming, setTrimming] = useState(false);
  const [title, setTitle] = useState(set.title ?? "");
  const [description, setDescription] = useState(set.description ?? "");
  const [saving, setSaving] = useState(false);
  const changed = title.trim() !== (set.title ?? "") || description.trim() !== (set.description ?? "");
  const byline = showDj ? djByline(set) : null;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!changed) return;
    setSaving(true);
    await onSave({ title: title.trim(), description: description.trim() });
    setSaving(false);
  };
  const discard = () => {
    setTitle(set.title ?? "");
    setDescription(set.description ?? "");
  };

  return (
    <Card className="flex flex-col gap-3 p-3">
      <form onSubmit={save} className="flex flex-col gap-3">
        <div className="flex gap-3">
          <DjSetCover
            setId={set.id}
            imageId={set.image_id ?? null}
            accessKey={set.access_key}
            onChange={onCoverChange}
            onError={onError}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-den-muted">
              <span>{formatDate(set.started_at)}</span>
              {byline && <Badge tone="orange">{byline}</Badge>}
              {set.is_private && <Badge tone="green">Private</Badge>}
              {showDj && <Badge tone="grey">{formatBytes(set.size_bytes)}</Badge>}
            </div>
            <input
              className={inputClass}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Untitled (shows the date)"
              maxLength={DJ_SET_TITLE_MAX_LENGTH}
              aria-label="Set title"
            />
            <DjSetPlayer set={set} />
          </div>
        </div>
        <textarea
          className={`${inputClass} min-h-20 resize-y`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Description: tracklist, vibe, what went wrong..."
          maxLength={DJ_SET_DESCRIPTION_MAX_LENGTH}
          aria-label="Set description"
        />
        {changed && (
          <div className="flex items-center justify-end gap-2">
            <Button size="sm" variant="quiet" onClick={discard} disabled={saving}>
              Discard
            </Button>
            <Button type="submit" size="sm" variant="primary" disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
        )}
      </form>
      {set.dj && (
        <SetDjsEditor
          setId={set.id}
          ownerId={set.dj.id}
          coDjs={set.co_djs ?? []}
          djs={djs}
          onChange={onCoDjsChange}
          onError={onError}
        />
      )}
      {trimming ? (
        <DjSetTrimmer
          set={set}
          onTrimmed={(trimmed) => {
            setTrimming(false);
            onTrimmed(trimmed);
          }}
          onCancel={() => setTrimming(false)}
          onError={onError}
        />
      ) : (
        <DjSetFooter
          isPrivate={set.dj ? Boolean(set.is_private) : null}
          onPrivacyChange={onPrivacyChange}
          onTrim={() => setTrimming(true)}
          onDelete={onDelete}
        />
      )}
    </Card>
  );
}

/**
 * A set someone else added the logged-in DJ to: who played it, when, and a player. It's
 * its own DJ's to change, so all there is to do is come off it.
 * @param props.set - The set.
 * @param props.guestId - The logged-in DJ.
 * @param props.onLeft - Called with the DJs still added to it, once they're off.
 * @param props.onError - Called with what went wrong.
 */
function JoinedSetCard({
  set,
  guestId,
  onLeft,
  onError,
}: {
  set: DjSet;
  guestId: number;
  onLeft: (coDjs: DjGuest[]) => void;
  onError: (message: string) => void;
}) {
  return (
    <Card className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-den-muted">
        <span>{formatDate(set.started_at)}</span>
        <Badge tone="orange">{djByline(set)}</Badge>
        {set.is_private && <Badge tone="green">Private</Badge>}
      </div>
      <p className="font-semibold text-den-ink">{djSetTitle(set)}</p>
      <DjSetPlayer set={set} />
      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-den-line pt-3 text-xs text-den-muted">
        <span className="min-w-0 flex-1">{set.dj?.name} added you to this one, so it&apos;s theirs to change.</span>
        <LeaveSetButton setId={set.id} guestId={guestId} onLeft={onLeft} onError={onError} />
      </div>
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
 * The recorded sets as editable cards: cover, title, a player, description, private or
 * public (a guest's), trim, delete. Errors from any card show above the list. The list comes with the page's login, so it has private sets too.
 * @param props.sets - From useDjSets.
 * @param props.guestId - Only the sets this dj played (their booth), the ones they were added to as JoinedSetCards; leave out for everyone's, marked by dj.
 */
export function DjSetList({ sets, guestId }: { sets: AdminData<DjSet[]>; guestId?: number }) {
  const adminFetch = useAdminFetch();
  const [flash, showFlash] = useFlash();
  const { data: djs } = usePoll(fetchDjProfiles, DJ_LIST_POLL_INTERVAL_MS);

  const replaceSet = (updated: DjSet) => {
    sets.setData((current) => current?.map((set) => (set.id === updated.id ? updated : set)) ?? null);
  };

  const patchSet = async (id: number, change: DjSetEdit | { is_private: boolean }, saved: string) => {
    try {
      const updated = await adminRequest<DjSet>(
        adminFetch,
        `${DJ_SETS_PATH}/${id}`,
        "couldn't save the set",
        jsonBody("PATCH", change)
      );
      if (!updated) return;
      replaceSet(updated);
      showFlash("success", saved);
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
  };

  const deleteSet = async (id: number) => {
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

  const setCoDjs = (id: number, coDjs: DjGuest[]) => {
    sets.setData((current) => current?.map((set) => (set.id === id ? { ...set, co_djs: coDjs } : set)) ?? null);
  };

  if (!sets.data) return <Muted>{sets.error ?? "Loading DJ sets..."}</Muted>;
  const shown = guestId === undefined ? sets.data : sets.data.filter((set) => isDjOn(set, guestId));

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
        {shown.map((set) =>
          guestId === undefined || set.dj?.id === guestId ? (
            <DjSetCard
              key={set.id}
              set={set}
              showDj={guestId === undefined}
              onSave={(edit) => patchSet(set.id, edit, "Saved.")}
              onPrivacyChange={(isPrivate) =>
                patchSet(set.id, { is_private: isPrivate }, isPrivate ? "It's private now." : "It's public now.")
              }
              onCoverChange={(imageId) => setCover(set.id, imageId)}
              djs={djs}
              onCoDjsChange={(coDjs) => setCoDjs(set.id, coDjs)}
              onTrimmed={(trimmed) => {
                replaceSet(trimmed);
                showFlash("success", "Trimmed.");
              }}
              onDelete={() => deleteSet(set.id)}
              onError={(message) => showFlash("error", message)}
            />
          ) : (
            <JoinedSetCard
              key={set.id}
              set={set}
              guestId={guestId}
              onLeft={(coDjs) => setCoDjs(set.id, coDjs)}
              onError={(message) => showFlash("error", message)}
            />
          )
        )}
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
      <ReportsPanel />
      <DjAlertsPanel onLabelledSet={sets.reload} />
      <DjGuestsPanel />
      <ChatModeration />
      <RoomPhotosPanel />
      <DjSetList sets={sets} />
    </div>
  );
}
