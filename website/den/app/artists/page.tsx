import { ARTISTS_PATH } from "@/app/opium-den/djApi";
import ArtistsPage from "@/components/opium-den/ArtistsPage";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "Artists",
  description: "Everyone who plays in the Opium Den, with their sets",
  path: ARTISTS_PATH,
});

export default function Page() {
  return <ArtistsPage />;
}
