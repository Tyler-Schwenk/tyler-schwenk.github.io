import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { djRoomPhotoUrl, type DjRoomPerson } from "@/app/opium-den/djApi";
import { stackBubbles, standingSpots, type RoomBubble } from "@/components/opium-den/roomStage";
import { showPersonMenu } from "~/features/moderation/personMenu";
import { usePalette } from "~/theme/theme";
import { Dancer } from "~/ui/dancers/Dancer";
import { dancerFor } from "~/ui/dancers/dancers";
import { Text } from "~/ui/Text";

const DANCER_HEIGHT_PX = 58;
const PHOTO_PX = 46;
/** someone standing there with their name over them. */
export const PERSON_HEIGHT_PX = 80;
// a phone's stage is narrow, so people spread out more than on the site
const MAX_SPACING_PCT = 24;
const RAISED_LIFT_PX = 44;
// past these, a bubble hangs off to one side of its person so it stays on the stage
const LEFT_EDGE_PCT = 26;
const RIGHT_EDGE_PCT = 74;
const BUBBLE_MAX_WIDTH_PX = 170;
const NAME_MAX_WIDTH_PX = 92;
const NAME_GAP_PX = 6;
const PERCENT = 100;

/** what someone looks like in a room: their dancer, or their own picture. */
export function PersonLook({ avatar, photoId, heightPx, dance = false }: { avatar: number; photoId: number | null; heightPx: number; dance?: boolean }) {
  const { ink } = usePalette();
  if (photoId === null) return <Dancer avatar={avatar} height={heightPx} dance={dance} />;
  const size = (heightPx * PHOTO_PX) / DANCER_HEIGHT_PX;
  return <Image source={djRoomPhotoUrl(photoId)} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: ink }} contentFit="cover" />;
}

function bubbleSide(leftPct: number) {
  if (leftPct < LEFT_EDGE_PCT) return { left: -8, alignItems: "flex-start" } as const;
  if (leftPct > RIGHT_EDGE_PCT) return { right: -8, alignItems: "flex-end" } as const;
  return { left: "50%", marginLeft: -BUBBLE_MAX_WIDTH_PX / 2, alignItems: "center" } as const;
}

function Person({
  person,
  leftPct,
  bubble,
  raised,
  layer,
  nameWidthPx,
  own,
  dance,
  room,
}: {
  person: DjRoomPerson;
  leftPct: number;
  bubble: RoomBubble | undefined;
  raised: boolean;
  layer: number;
  nameWidthPx: number;
  own: boolean;
  dance: boolean;
  room: string | null;
}) {
  const palette = usePalette();
  const look = person.photo_id === null ? dancerFor(person.avatar).name : "their own picture";
  const saying = bubble ? `, saying ${bubble.content}` : "";
  return (
    <Animated.View entering={FadeIn} style={[styles.person, { left: `${leftPct}%`, zIndex: layer }]}>
      {bubble && (
        // a fixed box around it, or it'd wrap to the width of whoever's saying it
        <View style={[styles.bubbleBox, bubbleSide(leftPct), { marginBottom: raised ? RAISED_LIFT_PX : 6 }]} pointerEvents="none">
          <Animated.View key={bubble.id} entering={ZoomIn.duration(150)} style={[styles.bubble, { borderColor: palette.ink, backgroundColor: palette.bg }]}>
            <Text variant="small" numberOfLines={3}>
              {bubble.content}
            </Text>
          </Animated.View>
        </View>
      )}
      <Pressable
        onPress={() => showPersonMenu({ name: person.nickname, authorId: person.author_id ?? null, room })}
        disabled={own}
        accessibilityRole="button"
        accessibilityLabel={`${person.nickname}, as ${look}${saying}`}
        accessibilityHint={own ? undefined : "Report or block them"}
        style={styles.body}
      >
        <Text variant="small" tone={own ? "accentSoft" : "ink"} numberOfLines={1} style={{ maxWidth: nameWidthPx }} maxFontSizeMultiplier={1.2}>
          {person.nickname}
        </Text>
        <PersonLook avatar={person.avatar} photoId={person.photo_id} heightPx={DANCER_HEIGHT_PX} dance={dance} />
      </Pressable>
    </Animated.View>
  );
}

/** everyone in a room, along the bottom of whatever they're in, with what they've just said over their heads. */
export function People({
  people,
  bubbles,
  ownName,
  dance,
  room,
}: {
  people: DjRoomPerson[];
  /** by lowercased name (roomStage.ts). */
  bubbles: Map<string, RoomBubble>;
  ownName: string;
  dance: boolean;
  /** the live room they're in, null for a replay. */
  room: string | null;
}) {
  const [widthPx, setWidthPx] = useState(0);
  const spots = standingSpots(people.length, MAX_SPACING_PCT);
  const spacingPx = spots.length > 1 ? ((spots[1] - spots[0]) / PERCENT) * widthPx : widthPx;
  const nameWidthPx = Math.min(NAME_MAX_WIDTH_PX, spacingPx - NAME_GAP_PX);
  const theirBubbles = people.map((person) => bubbles.get(person.nickname.toLowerCase()));
  const bubbleSpots = stackBubbles(theirBubbles, spots);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={(event) => setWidthPx(event.nativeEvent.layout.width)}>
      {people.map((person, i) => (
        <Person
          // a replay's stays can overlap on a dancer's number, so the name keeps them apart
          key={`${person.avatar}-${person.nickname.toLowerCase()}`}
          person={person}
          leftPct={spots[i]}
          bubble={theirBubbles[i]}
          raised={bubbleSpots[i]?.raised ?? false}
          layer={bubbleSpots[i]?.layer ?? 0}
          nameWidthPx={nameWidthPx}
          own={person.nickname.toLowerCase() === ownName.toLowerCase()}
          dance={dance}
          room={room}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  person: { position: "absolute", bottom: 2, transform: [{ translateX: "-50%" }], alignItems: "center" },
  body: { alignItems: "center" },
  bubbleBox: { position: "absolute", bottom: "100%", width: BUBBLE_MAX_WIDTH_PX },
  bubble: { borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
});
