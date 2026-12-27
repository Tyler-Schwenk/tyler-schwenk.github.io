import { useState } from "react";
import { errorText } from "~/api/client";

type Outcome = { text: string; bad: boolean };

/** runs something a button does: busy while it's going, then how it went, to show under it. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  /** resolves true if it worked. done is what to say then, if anything. */
  const run = async (action: () => Promise<unknown>, done?: string): Promise<boolean> => {
    setBusy(true);
    setOutcome(null);
    try {
      await action();
      if (done) setOutcome({ text: done, bad: false });
      return true;
    } catch (err) {
      setOutcome({ text: errorText(err), bad: true });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, run, notice: { text: outcome?.text ?? null, bad: outcome?.bad ?? false }, say: (text: string, bad = false) => setOutcome({ text, bad }) };
}
