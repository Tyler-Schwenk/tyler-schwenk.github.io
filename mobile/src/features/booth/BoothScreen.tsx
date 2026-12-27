import { StyleSheet, View } from "react-native";
import { plural } from "@/app/admin/format";
import { djByline, djOwnPhotoUrl, djProfilePath, djSetImageUrl, djsOn, liveRoomPath, type DjGuestMe, type DjLiveStream } from "@/app/opium-den/djApi";
import { go } from "~/lib/go";
import { reloadMember } from "~/session/session";
import { GAP } from "~/theme/theme";
import { Button } from "~/ui/Button";
import { Card, Row, Section } from "~/ui/blocks";
import { Cover } from "~/ui/Cover";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { AlertComposer } from "./AlertComposer";
import { CoverEditor } from "./CoverEditor";
import { PlayedWith } from "./PlayedWith";
import { changeCoDj, changeCover } from "./setEdits";
import { useBooth } from "./useBooth";
import { WithDj } from "./WithDj";
import { TextAction } from "./TextAction";

const PHOTO_PX = 64;

function Who({ dj }: { dj: DjGuestMe }) {
  return (
    <View style={styles.who}>
      <Cover uri={djOwnPhotoUrl(dj)} size={PHOTO_PX} />
      <View style={styles.words}>
        <Text variant="heading" numberOfLines={2}>
          {dj.name}
        </Text>
        <Text variant="small" tone="muted">{`@${dj.handle}`}</Text>
      </View>
    </View>
  );
}

function Waiting({ dj }: { dj: DjGuestMe }) {
  return (
    <Card urgent>
      <Text variant="heading">Next, Tyler lets you in</Text>
      <Text tone="muted">
        {dj.email ? `You'll get an email at ${dj.email} when it happens, and a notification if they're on. ` : ""}
        Meanwhile you can fill in your page and get a head start on setup. Nothing here is public yet.
      </Text>
    </Card>
  );
}

function OnAir({ stream, ownerId }: { stream: DjLiveStream; ownerId: number }) {
  const { set_id: setId, image_id: imageId } = stream;
  return (
    <>
      <Card urgent>
        <Text variant="heading" tone="accentSoft">
          You&apos;re on air
        </Text>
        <Text tone="muted">{`It's recording, with ${plural(stream.listeners, "listener")} in your room.`}</Text>
        <Button label="Your room" icon="live" onPress={() => go(liveRoomPath(stream.room))} />
      </Card>
      {setId !== null && (
        <Section name="This set">
          <CoverEditor
            uri={imageId === null ? null : djSetImageUrl(setId, imageId, true)}
            what="cover"
            hint="It shows in the room while you play, and stays with the recording."
            onChange={(form) => changeCover(setId, form)}
          />
          <PlayedWith setId={setId} ownerId={ownerId} coDjs={stream.co_djs ?? []} />
        </Section>
      )}
    </>
  );
}

function Joined({ stream, dj }: { stream: DjLiveStream; dj: DjGuestMe }) {
  const { set_id: setId } = stream;
  return (
    <Card urgent>
      <Text variant="heading" tone="accentSoft">{`You're on air in ${stream.dj?.name ?? "someone"}'s set`}</Text>
      <Text tone="muted">They added you, so it&apos;s on your page too once it ends.</Text>
      <Button label="The room" icon="live" onPress={() => go(liveRoomPath(stream.room))} />
      {setId !== null && <TextAction label="take yourself off it" action={() => changeCoDj(setId, dj, false)} />}
    </Card>
  );
}

function OffAir({ streams }: { streams: DjLiveStream[] }) {
  if (streams.length === 0) {
    return (
      <Card>
        <Text variant="heading">Off air</Text>
        <Text tone="muted">Play something and butt goes live on its own. This page shows it within a few seconds.</Text>
      </Card>
    );
  }
  const who = streams.map((stream) => djByline(stream) ?? "Someone").join(" and ");
  const severalOn = streams.length > 1 || djsOn(streams[0]).length > 1;
  return (
    <Card>
      <Text variant="heading">{`${who} ${severalOn ? "are" : "is"} on air`}</Text>
      <Text tone="muted">You can go on too: you get your own room next to theirs. Play something and butt goes live on its own.</Text>
    </Card>
  );
}

function Booth({ dj }: { dj: DjGuestMe }) {
  const { streams, ownStream, joinedStream, sets, settingUp, setup } = useBooth(dj);
  const doneCount = setup.filter((item) => item.done).length;
  const setCount = sets.data?.length;
  const isPageFilled = dj.photo_id !== null || Boolean(dj.bio);
  const setupRow = !dj.is_admin_dj && (
    <Row icon="check" title={settingUp ? "Set up your stream" : "Stream settings"} detail={settingUp ? `${doneCount} of ${setup.length} done` : "what goes in butt"} onPress={() => go("/booth/setup")} />
  );
  const standing = ownStream ? (
    <OnAir stream={ownStream} ownerId={dj.id} />
  ) : joinedStream ? (
    <Joined stream={joinedStream} dj={dj} />
  ) : (
    <OffAir streams={streams} />
  );
  return (
    <Screen onRefresh={() => Promise.all([reloadMember(), sets.refetch()])}>
      <Who dj={dj} />
      {dj.is_waiting ? <Waiting dj={dj} /> : standing}
      {ownStream && <AlertComposer name={dj.name} />}
      <View>
        {settingUp && setupRow}
        {!dj.is_waiting && <Row icon="archive" title="Your sets" detail={setCount ? plural(setCount, "set") : "none yet"} onPress={() => go("/booth/sets")} />}
        <Row icon="camera" title="Your page" detail={isPageFilled ? "photo, bio and links" : "add a photo, a bio and links"} onPress={() => go("/booth/page")} />
        {!dj.is_waiting && <Row icon="artists" title="See your page" onPress={() => go(djProfilePath(dj.handle))} />}
        {!settingUp && setupRow}
        <Row icon="more" title="Guide and fixes" detail="how going live works" onPress={() => go("/booth/guide")} />
      </View>
      {dj.is_admin_dj && (
        <Text variant="small" tone="muted">
          You stream to /live with icecast&apos;s own password, so there&apos;s nothing to set up here. DJs, reports and everyone&apos;s sets are on the website, at /admin.
        </Text>
      )}
    </Screen>
  );
}

/** a dj's booth: on air or not, telling people, their sets, their page and their setup. */
export function BoothScreen() {
  return <WithDj>{(dj) => <Booth dj={dj} />}</WithDj>;
}

const styles = StyleSheet.create({
  who: { flexDirection: "row", alignItems: "center", gap: GAP.md },
  words: { flex: 1, minWidth: 0 },
});
