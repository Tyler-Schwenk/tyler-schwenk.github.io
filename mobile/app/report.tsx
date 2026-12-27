import { useLocalSearchParams } from "expo-router";
import { ReportScreen } from "~/features/moderation/ReportScreen";
import { idParam } from "~/lib/params";

export default function ReportRoute() {
  const { name, messageId, content, authorId, room } = useLocalSearchParams<{ name: string; messageId?: string; content?: string; authorId?: string; room?: string }>();
  const message = idParam(messageId);
  const target = message === null ? { author_id: authorId ?? "", room: room ?? "" } : { message_id: message };
  return <ReportScreen name={name} content={content} target={target} authorId={authorId} />;
}
