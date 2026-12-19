import type { Metadata } from "next";
import MusicLibrary from "@/components/opium-den/library/MusicLibrary";

export const metadata: Metadata = {
  title: "The library",
  robots: { index: false, follow: false },
};

/** the music library, for tyler and the people he's let in. see website/docs/MUSIC_LIBRARY.md. */
export default function LibraryPage() {
  return <MusicLibrary />;
}
