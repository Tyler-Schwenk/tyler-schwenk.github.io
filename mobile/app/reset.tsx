import { useLocalSearchParams } from "expo-router";
import { ResetScreen } from "~/features/account/ResetScreen";

export default function ResetRoute() {
  const { reset } = useLocalSearchParams<{ reset?: string }>();
  return <ResetScreen resetToken={reset} />;
}
