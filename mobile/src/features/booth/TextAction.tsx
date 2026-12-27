import { useAction } from "~/lib/useAction";
import { TextButton } from "~/ui/Button";
import { Notice } from "~/ui/blocks";

/** a quiet button that does one thing, and says if it didn't work. */
export function TextAction({ label, action }: { label: string; action: () => Promise<unknown> }) {
  const { busy, run, notice } = useAction();
  return (
    <>
      <TextButton label={label} tone="muted" disabled={busy} onPress={() => run(action)} />
      <Notice {...notice} />
    </>
  );
}
