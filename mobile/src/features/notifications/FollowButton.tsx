import { useAction } from "~/lib/useAction";
import { Button } from "~/ui/Button";
import { Notice } from "~/ui/blocks";
import { setFollowing, usePush } from "./push";

/** hears about one dj's live sets, or stops. */
export function FollowButton({ djId, name }: { djId: number; name: string }) {
  const allDjs = usePush((state) => state.token !== null && state.allDjs);
  const isFollowing = usePush((state) => state.token !== null && state.djIds.includes(djId));
  const { busy, run, notice } = useAction();
  if (allDjs) return <Notice text="you hear about every DJ, so this one too" />;
  return (
    <>
      <Button
        label={isFollowing ? "Following" : "Notify me"}
        accessibilityLabel={isFollowing ? `Stop notifications about ${name}` : `Notify me when ${name}'s live`}
        icon={isFollowing ? "bellOn" : "bell"}
        selected={isFollowing}
        busy={busy}
        onPress={() => run(() => setFollowing(djId, !isFollowing))}
      />
      <Notice {...notice} />
    </>
  );
}
