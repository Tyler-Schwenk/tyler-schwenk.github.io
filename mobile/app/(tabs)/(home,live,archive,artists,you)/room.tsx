import { Redirect, useLocalSearchParams } from "expo-router";
import { RoomScreen } from "~/features/room/RoomScreen";

export default function RoomRoute() {
  const { room } = useLocalSearchParams<{ room?: string }>();
  if (room === undefined) return <Redirect href="/live" />;
  return <RoomScreen key={room} room={room} />;
}
