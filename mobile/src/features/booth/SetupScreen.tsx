import { useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { DJ_GUEST_ME_PATH, type DjGuestMe, type DjSetupHandStep } from "@/app/opium-den/djApi";
import { djSetupItems, nextDjSetupItem, type DjSetupItem, type DjSetupItemId } from "@/components/opium-den/djSetup";
import {
  ADD_SERVER,
  BUTT_AUDIO_SETTINGS,
  BUTT_STREAM_SETTINGS,
  INSTALL_TAILSCALE,
  PLAY_FIRST_SET,
  SAVE_BUTT,
  SOUND_INTO_BUTT,
  TEST_BUTT,
} from "@/components/opium-den/djSetupText";
import { go } from "~/lib/go";
import { useAction } from "~/lib/useAction";
import { adoptDj, authedRequest } from "~/session/session";
import { GAP, TOUCH_TARGET, usePalette } from "~/theme/theme";
import { Button, TextButton } from "~/ui/Button";
import { Loading, Notice } from "~/ui/blocks";
import { Icon } from "~/ui/icons";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { ButtSettings } from "./ButtSettings";
import { RichText, SettingsTable } from "./RichText";
import { useBooth } from "./useBooth";
import { WithDj } from "./WithDj";

function Invite({ url }: { url: string | null }) {
  if (url === null) return <Text tone="muted">The invite to the den&apos;s server isn&apos;t set up yet. Tyler&apos;s on it, and it shows up here once it is.</Text>;
  return (
    <>
      <Text tone="muted">Open it on your DJ laptop. It adds fart-pi, the den&apos;s server, to your Tailscale, and gives it access to nothing of yours.</Text>
      <Button label="Open the invite" onPress={() => Linking.openURL(url)} />
    </>
  );
}

function StepBody({ id, dj }: { id: DjSetupItemId; dj: DjGuestMe }) {
  switch (id) {
    case "page":
      return (
        <>
          <Text tone="muted">A photo, a bit about you, and your links. It&apos;s what people see when they tap your name.</Text>
          <Button label="Go to your page" onPress={() => go("/booth/page")} />
        </>
      );
    case "tailscale":
      return <RichText text={INSTALL_TAILSCALE} />;
    case "sound":
      return SOUND_INTO_BUTT.map((text, i) => <RichText key={i} text={text} />);
    case "invite":
      return <Invite url={dj.tailscale_invite_url} />;
    case "settings":
      return (
        <>
          <Text tone="muted">In butt&apos;s Settings, add a server (Main, Server, Add) with these:</Text>
          <ButtSettings dj={dj} />
          <RichText text={ADD_SERVER} />
          <SettingsTable where="Audio" rows={BUTT_AUDIO_SETTINGS} />
          <SettingsTable where="Stream (tick both)" rows={BUTT_STREAM_SETTINGS} />
          {SAVE_BUTT.map((text, i) => (
            <RichText key={i} text={text} />
          ))}
          <Text tone="muted">{TEST_BUTT}</Text>
        </>
      );
    case "play":
      return <Text tone="muted">{PLAY_FIRST_SET}</Text>;
  }
}

function tagOf(item: DjSetupItem): string | null {
  if (item.done) return "done";
  return item.lockedUntil ?? (item.optional ? "optional" : null);
}

function Step({ item, open, onToggle, dj, busy, onTick }: { item: DjSetupItem; open: boolean; onToggle: () => void; dj: DjGuestMe; busy: boolean; onTick: (step: DjSetupHandStep, done: boolean) => void }) {
  const palette = usePalette();
  const { handStep, done } = item;
  const locked = item.lockedUntil !== null && !done;
  const tag = tagOf(item);
  // a tick the booth worked out for itself (butt connected, they've played) can't be taken back
  const canTick = handStep !== null && (!done || dj.setup_done.includes(handStep));
  return (
    <View style={[styles.step, { borderColor: palette.line }]}>
      <Pressable
        onPress={onToggle}
        disabled={locked}
        style={styles.title}
        accessibilityRole="button"
        accessibilityLabel={tag ? `${item.title}, ${tag}` : item.title}
        accessibilityState={{ expanded: open, disabled: locked }}
      >
        <View style={[styles.tick, { borderColor: done ? palette.ink : palette.faint, backgroundColor: done ? palette.ink : "transparent" }]}>
          {done && <Icon name="check" size={14} color={palette.bg} />}
        </View>
        <View style={styles.words}>
          <Text tone={locked ? "faint" : "ink"}>{item.title}</Text>
          {tag && (
            <Text variant="small" tone="muted">
              {tag}
            </Text>
          )}
        </View>
      </Pressable>
      {open && !locked && (
        <View style={styles.body}>
          <StepBody id={item.id} dj={dj} />
          {canTick && <Button label={done ? "Not done yet" : "Mark as done"} filled={!done} busy={busy} onPress={() => onTick(handStep, !done)} />}
        </View>
      )}
    </View>
  );
}

function Checklist({ dj, played, setup }: { dj: DjGuestMe; played: boolean; setup: DjSetupItem[] }) {
  // once it's all done, they're here for their settings
  const [openId, setOpenId] = useState<DjSetupItemId | null>(() => nextDjSetupItem(setup) ?? "settings");
  const { busy, run, notice } = useAction();
  const tick = (step: DjSetupHandStep, done: boolean) =>
    run(async () => {
      const updated = await authedRequest<DjGuestMe>(`${DJ_GUEST_ME_PATH}/setup`, "couldn't save that", { method: "PUT", json: { step, done } });
      adoptDj(updated);
      if (done) setOpenId(nextDjSetupItem(djSetupItems(updated, played)));
    });
  return (
    <View>
      {setup.map((item) => (
        <Step key={item.id} item={item} open={openId === item.id} onToggle={() => setOpenId(openId === item.id ? null : item.id)} dj={dj} busy={busy} onTick={tick} />
      ))}
      <Notice {...notice} />
    </View>
  );
}

function Setup({ dj }: { dj: DjGuestMe }) {
  const { played, setup, sets } = useBooth(dj);
  // which step opens first depends on whether they've played
  const isKnown = sets.data !== undefined || sets.error !== null;
  return (
    <Screen>
      <Text tone="muted">This part happens on your DJ laptop. The steps tick themselves once the den sees butt connect.</Text>
      {isKnown ? <Checklist dj={dj} played={played} setup={setup} /> : <Loading what="your setup" />}
      <TextButton label="stuck? the guide has fixes" onPress={() => go("/booth/guide")} />
    </Screen>
  );
}

/** everything between having a dj account and a first set, and where a dj finds their butt settings later. */
export function SetupScreen() {
  return <WithDj>{(dj) => <Setup dj={dj} />}</WithDj>;
}

const styles = StyleSheet.create({
  step: { borderBottomWidth: 1 },
  title: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: TOUCH_TARGET + 8 },
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  words: { flex: 1, minWidth: 0 },
  body: { gap: GAP.md, paddingBottom: GAP.lg },
});
