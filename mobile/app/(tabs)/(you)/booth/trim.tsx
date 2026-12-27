import { useLocalSearchParams } from "expo-router";
import { TrimScreen } from "~/features/booth/TrimScreen";
import { idParam } from "~/lib/params";

export default function TrimRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <TrimScreen setId={idParam(id)} />;
}
