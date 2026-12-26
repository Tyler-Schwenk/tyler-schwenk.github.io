import Link from "next/link";
import DjAdminLink from "@/components/opium-den/DjAdminLink";
import DjBooth from "@/components/opium-den/DjBooth";
import { DEFAULT_PREVIEW_IMAGE, pageMetadata } from "@/lib/siteMetadata";

export const metadata = pageMetadata({
  title: "Live from the den",
  description: "DJ sets from the Opium Den: live whenever someone's on the decks, and every past set with its chat",
  path: "/opium-den/live",
  image: DEFAULT_PREVIEW_IMAGE,
});

/**
 * the live section: everything dj. the live monitor (the live room's way in, with
 * alerts), the djs (tyler too) with the way in for new ones, then every recorded set
 * drawn to scale, filterable by dj, each opening out to its waveform and chat. signed in as the admin, the top
 * bar also links to the dj admin. the frame and look come from app/opium-den/layout.tsx,
 * the player from the root layout. see website/docs/OPIUM_DEN.md.
 *
 * @returns {JSX.Element} the live section's page.
 */
export default function LiveSectionPage() {
  return (
    <main>
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
        <div className="flex justify-between pb-4 font-den-mono text-[11px] uppercase">
          <Link href="/opium-den" className="transition-colors hover:text-den-accent-soft">
            &larr; Opium Den
          </Link>
          <div className="flex gap-5">
            <span className="hidden text-den-muted sm:inline">every set recorded, with its chat</span>
            <DjAdminLink />
          </div>
        </div>

        <DjBooth />

        <footer className="mt-12">
          <Link href="/opium-den" className="font-den-mono text-[11px] uppercase text-den-muted transition-colors hover:text-den-accent-soft">
            Back to the den
          </Link>
        </footer>
      </div>
    </main>
  );
}
