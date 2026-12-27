import { usePreventRemove } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";

/** asks before going back from a page with edits that haven't been saved. */
export function useKeepEdits(changed: boolean): void {
  const [leaving, setLeaving] = useState(false);
  usePreventRemove(changed && !leaving, ({ repeat }) =>
    Alert.alert("Leave without saving?", "What you've changed here will be lost.", [
      {
        text: "Leave",
        style: "destructive",
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
      { text: "Keep editing", style: "cancel" },
    ])
  );
}
