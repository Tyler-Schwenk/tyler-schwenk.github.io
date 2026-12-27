import { useLocalSearchParams } from "expo-router";
import type { ProfileReason } from "~/features/account/askForProfile";
import { JoinScreen } from "~/features/account/JoinScreen";

export default function JoinRoute() {
  const { reason, login } = useLocalSearchParams<{ reason?: ProfileReason; login?: string }>();
  return <JoinScreen reason={reason} toLogIn={login !== undefined} />;
}
