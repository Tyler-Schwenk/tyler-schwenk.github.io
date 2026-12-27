import { StyleSheet, View } from "react-native";
import { PersonLook } from "~/features/room/People";
import { useBlocks } from "~/features/moderation/blocks";
import { usePush } from "~/features/notifications/push";
import { go } from "~/lib/go";
import { useLoggedIn, useSession } from "~/session/session";
import { GAP } from "~/theme/theme";
import { Button } from "~/ui/Button";
import { Card, Row } from "~/ui/blocks";
import { Icon } from "~/ui/icons";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";

const LOOK_PX = 78;

function Who() {
  const me = useSession((state) => state.me);
  const loggedIn = useLoggedIn();
  const hasLook = me.photoId !== null || me.avatar !== null;
  return (
    <Card>
      <View style={styles.who}>
        {hasLook ? <PersonLook avatar={me.avatar ?? 0} photoId={me.photoId} heightPx={LOOK_PX} dance /> : <Icon name="you" size={LOOK_PX * 0.7} />}
        <View style={styles.name}>
          <Text variant="heading" numberOfLines={2}>
            {me.name}
          </Text>
          <Text variant="small" tone="muted">
            {loggedIn ? "that's you in the rooms" : "a guest, just on this phone"}
          </Text>
        </View>
      </View>
      <Button label="Name and dancer" onPress={() => go("/profile")} />
      {!loggedIn && (
        <>
          <Text variant="small" tone="muted">
            Make a profile to chat and keep your name on every phone. Listening never needs one.
          </Text>
          <View style={styles.buttons}>
            <Button label="Create profile" filled onPress={() => go("/join")} style={styles.button} />
            <Button label="Log in" onPress={() => go("/join?login=1")} style={styles.button} />
          </View>
        </>
      )}
    </Card>
  );
}

/** the you tab: who you are, and everything that's yours to change. */
export function YouScreen() {
  const loggedIn = useLoggedIn();
  const dj = useSession((state) => state.member?.dj);
  const isPushOn = usePush((state) => state.token !== null);
  const blockedCount = useBlocks().length;
  const booth = dj ? (dj.is_waiting ? "waiting for Tyler to let you in" : `@${dj.handle}`) : "play your own sets live";
  return (
    <Screen>
      <Who />
      <View>
        <Row icon="live" title={dj ? "Your DJ booth" : "Become a DJ"} detail={booth} onPress={() => go("/booth")} />
        <Row icon={isPushOn ? "bellOn" : "bell"} title="Notifications" detail={isPushOn ? "on" : "off"} onPress={() => go("/notifications")} />
        {loggedIn && <Row icon="you" title="Account" detail="email, password, delete" onPress={() => go("/account")} />}
        {blockedCount > 0 && <Row icon="close" title="Blocked people" detail={String(blockedCount)} onPress={() => go("/blocked")} />}
        <Row icon="artists" title="About and contact" onPress={() => go("/about")} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: "row", alignItems: "center", gap: GAP.md },
  name: { flex: 1, minWidth: 0, gap: 2 },
  buttons: { flexDirection: "row", gap: GAP.sm, marginHorizontal: -6 },
  button: { flex: 1, paddingHorizontal: 12 },
});
