import { useLocalSearchParams } from "expo-router";
import { EditSetScreen } from "~/features/booth/EditSetScreen";
import { idParam } from "~/lib/params";

export default function EditSetRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <EditSetScreen setId={idParam(id)} />;
}
