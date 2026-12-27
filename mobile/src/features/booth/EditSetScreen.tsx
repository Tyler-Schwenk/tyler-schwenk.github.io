import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { formatDate, formatDuration } from "@/app/admin/format";
import { djSetPagePath, djSetThumbUrl, djSetTitle, djSetTrackId, type DjSet } from "@/app/opium-den/djApi";
import { errorText } from "~/api/client";
import { useSet } from "~/api/queries";
import { go } from "~/lib/go";
import { useAction } from "~/lib/useAction";
import { useKeepEdits } from "~/lib/useKeepEdits";
import { player } from "~/player/player";
import { useSession } from "~/session/session";
import { AMBER, PaletteContext } from "~/theme/theme";
import { Button, TextButton } from "~/ui/Button";
import { Loading, Notice, Problem, Row, Section } from "~/ui/blocks";
import { Field } from "~/ui/Field";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { CoverEditor } from "./CoverEditor";
import { PlayedWith } from "./PlayedWith";
import { changeCover, changeSet, deleteSet } from "./setEdits";

// the backend's limits (MAX_DJ_SET_TITLE_LENGTH and MAX_DJ_SET_DESCRIPTION_LENGTH)
const TITLE_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 5000;

function Words({ set }: { set: DjSet }) {
  const [title, setTitle] = useState(set.title ?? "");
  const [description, setDescription] = useState(set.description ?? "");
  const { busy, run, notice } = useAction();
  const changed = title.trim() !== (set.title ?? "") || description.trim() !== (set.description ?? "");
  useKeepEdits(changed);
  return (
    <>
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="Untitled (shows the date)" maxLength={TITLE_MAX_LENGTH} />
      <Field label="Description" value={description} onChangeText={setDescription} placeholder="Tracklist, vibe, what went wrong..." multiline maxLength={DESCRIPTION_MAX_LENGTH} />
      <Notice {...notice} />
      <Button label="Save" filled busy={busy} disabled={!changed} onPress={() => run(() => changeSet(set.id, { title: title.trim(), description: description.trim() }), "Saved.")} />
    </>
  );
}

function Privacy({ set }: { set: DjSet }) {
  const { busy, run, notice } = useAction();
  const isPrivate = set.is_private === true;
  return (
    <Section name="Who can see it">
      <Text tone="muted">{isPrivate ? "Only its DJs and Tyler." : "Everyone. It's in the archive and on your page."}</Text>
      <Button label={isPrivate ? "Make it public" : "Make it private"} busy={busy} onPress={() => run(() => changeSet(set.id, { is_private: !isPrivate }))} />
      <Notice {...notice} />
    </Section>
  );
}

function Delete({ set }: { set: DjSet }) {
  const { busy, run, notice } = useAction();
  const remove = async () => {
    const isGone = await run(async () => {
      if (player.getState().track?.id === djSetTrackId(set.id)) player.stop();
      await deleteSet(set.id);
    });
    if (isGone) router.dismissTo("/booth/sets");
  };
  const confirm = () =>
    Alert.alert(`Delete ${djSetTitle(set)}?`, "The recording, its cover and its place on your page go for good.", [
      { text: "Delete", style: "destructive", onPress: remove },
      { text: "Cancel", style: "cancel" },
    ]);
  return (
    <>
      <TextButton label="delete this set" tone="accentSoft" disabled={busy} onPress={confirm} />
      <Notice {...notice} />
    </>
  );
}

function EditSet({ set }: { set: DjSet }) {
  return (
    <>
      <Text variant="small" tone="muted">{`${formatDate(set.started_at)} · ${formatDuration(set.duration_s)}`}</Text>
      <CoverEditor uri={set.image_id == null ? null : djSetThumbUrl(set)} what="cover" hint="Without one, it shows your photo." onChange={(form) => changeCover(set.id, form)} />
      <Words key={`${set.title} ${set.description}`} set={set} />
      {set.dj && <PlayedWith setId={set.id} ownerId={set.dj.id} coDjs={set.co_djs ?? []} />}
      <Privacy set={set} />
      <View>
        <Row title="Trim it" detail="cut the start or end off" onPress={() => go(`/booth/trim?id=${set.id}`)} />
        <Row title="Open it" detail="how everyone sees it" onPress={() => go(djSetPagePath(set.id))} />
      </View>
      <Delete set={set} />
    </>
  );
}

/** one of a dj's own sets, to name, cover, credit, hide, trim or delete. */
export function EditSetScreen({ setId }: { setId: number | null }) {
  const { data: set, error, refetch } = useSet(setId);
  const djId = useSession((state) => state.member?.dj?.id);
  const isOwn = set !== undefined && set.dj?.id === djId;
  return (
    <PaletteContext value={AMBER}>
      <Screen>
        {setId === null && <Problem message="that link doesn't point at a set." />}
        {setId !== null && set === undefined && (error ? <Problem message={errorText(error)} onRetry={refetch} /> : <Loading what="the set" />)}
        {set && (isOwn ? <EditSet set={set} /> : <Problem message="this one's not your set, so it's not yours to change." />)}
      </Screen>
    </PaletteContext>
  );
}
