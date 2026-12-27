import { Redirect, useLocalSearchParams } from "expo-router";
import { ArtistScreen } from "~/features/artists/ArtistScreen";

export default function ArtistRoute() {
  const { name } = useLocalSearchParams<{ name?: string }>();
  if (name === undefined) return <Redirect href="/artists" />;
  return <ArtistScreen handle={name} />;
}
