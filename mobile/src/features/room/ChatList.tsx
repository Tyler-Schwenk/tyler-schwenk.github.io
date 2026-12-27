import type { ReactNode } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import type { DjChatMessage } from "@/app/opium-den/djApi";
import { showPersonMenu } from "~/features/moderation/personMenu";
import { GAP, usePalette } from "~/theme/theme";
import { Text } from "~/ui/Text";

function ChatLine<T extends DjChatMessage>({ message, own, room, time, onPress }: { message: T; own: boolean; room: string | null; time: string; onPress?: () => void }) {
  const palette = usePalette();
  const showMenu = () =>
    showPersonMenu({ name: message.nickname, authorId: message.author_id ?? null, room, message: { id: message.id, content: message.content } });
  return (
    <Pressable
      onPress={onPress ?? (own ? undefined : showMenu)}
      onLongPress={own ? undefined : showMenu}
      accessibilityLabel={`${message.nickname}, ${time}: ${message.content}`}
      accessibilityHint={onPress ? "Plays the set from here. Long press to report or block" : own ? undefined : "Report or block them"}
      style={({ pressed }) => [styles.line, pressed && { backgroundColor: palette.raised }]}
    >
      <Text>
        <Text variant="small" tone="faint">
          {time}{" "}
        </Text>
        <Text tone={own ? "ink" : "accentSoft"}>{message.nickname.toUpperCase()}</Text> {message.content}
      </Text>
    </Pressable>
  );
}

/** a chat, newest at the bottom, staying there unless you've scrolled up to read. */
export function ChatList<T extends DjChatMessage>({
  messages,
  ownName,
  room,
  timeOf,
  onPressMessage,
  empty,
}: {
  /** oldest first. */
  messages: T[];
  ownName: string;
  room: string | null;
  timeOf: (message: T) => string;
  onPressMessage?: (message: T) => void;
  /** what to show with nothing in it. */
  empty: ReactNode;
}) {
  if (messages.length === 0) return <View style={styles.empty}>{empty}</View>;
  return (
    <FlatList
      // upside down keeps it at the newest without chasing it
      inverted
      data={[...messages].reverse()}
      keyExtractor={(message) => String(message.id)}
      renderItem={({ item }) => (
        <ChatLine
          message={item}
          own={item.nickname === ownName}
          room={room}
          time={timeOf(item)}
          onPress={onPressMessage && (() => onPressMessage(item))}
        />
      )}
      keyboardShouldPersistTaps="handled"
      style={styles.list}
      contentContainerStyle={styles.content}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingVertical: GAP.sm },
  line: { paddingVertical: 5 },
  empty: { flex: 1, paddingVertical: GAP.md },
});
