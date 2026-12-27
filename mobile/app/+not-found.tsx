import { router } from "expo-router";
import { Button } from "~/ui/Button";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";

export default function NotFound() {
  return (
    <Screen>
      <Text>There&apos;s nothing at that link.</Text>
      <Button label="Home" onPress={() => router.replace("/")} />
    </Screen>
  );
}
