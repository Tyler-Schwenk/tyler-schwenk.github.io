import * as Haptics from "expo-haptics";
import { IconButton } from "~/ui/Button";
import { Text } from "~/ui/Text";
import { SKIP_BACK_S, SKIP_FORWARD_S } from "./engine";
import { player } from "./player";

/** jumps back 15 s or on 30 in whatever's playing. */
export function SkipButton({ direction, disabled }: { direction: "back" | "forward"; disabled?: boolean }) {
  const seconds = direction === "back" ? SKIP_BACK_S : SKIP_FORWARD_S;
  const skip = () => {
    Haptics.selectionAsync();
    player.seekBy(direction === "back" ? -seconds : seconds);
  };
  return (
    <IconButton label={`Skip ${direction} ${seconds} seconds`} onPress={skip} disabled={disabled}>
      <Text variant="heading">{direction === "back" ? `-${seconds}` : `+${seconds}`}</Text>
    </IconButton>
  );
}
