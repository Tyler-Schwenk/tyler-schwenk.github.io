import { useLocalSearchParams } from "expo-router";
import { parseMoment } from "@/components/opium-den/momentLinks";
import { SetScreen } from "~/features/sets/SetScreen";
import { idParam } from "~/lib/params";

export default function SetRoute() {
  const { id, t } = useLocalSearchParams<{ id?: string; t?: string }>();
  const setId = idParam(id);
  return <SetScreen key={setId} setId={setId} linkedAtS={parseMoment(t ?? null)} />;
}
