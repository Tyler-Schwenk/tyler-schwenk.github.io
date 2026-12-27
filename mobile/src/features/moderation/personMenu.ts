import { router } from "expo-router";
import { Alert } from "react-native";
import { block } from "./blocks";

export type Person = {
  name: string;
  /** null on messages from before the den kept who sent them. */
  authorId: string | null;
  /** the live room they're in, null in a replay. */
  room?: string | null;
  /** the message this is about, if it's one. */
  message?: { id: number; content: string };
};

function reportParams({ name, authorId, room, message }: Person): Record<string, string> | null {
  if (message) return { name, messageId: String(message.id), content: message.content };
  return authorId && room ? { name, authorId, room } : null;
}

/** what you can do about someone: report them or what they said, or stop seeing them. */
export function showPersonMenu(person: Person): void {
  const { name, authorId, message } = person;
  const params = reportParams(person);
  Alert.alert(
    name,
    message?.content,
    [
      ...(params ? [{ text: "Report", onPress: () => router.push({ pathname: "/report", params }) }] : []),
      ...(authorId ? [{ text: "Block", style: "destructive" as const, onPress: () => confirmBlock(name, authorId) }] : []),
      { text: "Cancel", style: "cancel" as const },
    ],
    { cancelable: true }
  );
}

function confirmBlock(name: string, authorId: string): void {
  Alert.alert(`Block ${name}?`, "You won't see them or what they say, here or in replays. They won't know. You can undo it in the You tab.", [
    { text: "Block", style: "destructive", onPress: () => block({ name, authorId }) },
    { text: "Cancel", style: "cancel" },
  ]);
}
