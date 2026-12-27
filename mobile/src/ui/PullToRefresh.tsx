import { useState } from "react";
import { RefreshControl, type RefreshControlProps } from "react-native";
import { usePalette } from "~/theme/theme";

/** pulling down loads it again, with the spinner up until it has. scroll views pass the rest of the props down. */
export function PullToRefresh({ load, ...rest }: { load: () => Promise<unknown> } & Omit<RefreshControlProps, "refreshing" | "onRefresh">) {
  const palette = usePalette();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };
  return (
    <RefreshControl {...rest} refreshing={refreshing} onRefresh={refresh} tintColor={palette.ink} colors={[palette.ink]} progressBackgroundColor={palette.raised} />
  );
}
