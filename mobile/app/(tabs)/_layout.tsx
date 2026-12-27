import { Tabs } from "expo-router/js-tabs";
import { TabBar } from "~/ui/TabBar";

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="(home)" />
      <Tabs.Screen name="(live)" />
      <Tabs.Screen name="(archive)" />
      <Tabs.Screen name="(artists)" />
      <Tabs.Screen name="(you)" />
    </Tabs>
  );
}
