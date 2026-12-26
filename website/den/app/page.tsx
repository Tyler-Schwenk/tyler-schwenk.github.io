import DjAdminLink from "@/components/opium-den/DjAdminLink";
import DjBooth from "@/components/opium-den/DjBooth";
import { DEN_SITE_NAME, denPageMetadata } from "@/den/denMetadata";
import { DEN_SITE_URL, SITE_URL } from "@/lib/siteMetadata";

// the rest of the den (what it is, the library) is still on the main site
const DEN_HOME_URL = `${SITE_URL}/opium-den`;

/** tells google the site's name for its results. */
const SITE_JSON_LD = { "@context": "https://schema.org", "@type": "WebSite", name: DEN_SITE_NAME, url: DEN_SITE_URL };

export const metadata = denPageMetadata({
  title: "Opium Den: live DJ sets",
  description: "DJ sets from the Opium Den: live whenever someone's on the decks, and every past set with its chat",
  path: "/",
});

/**
 * the live section: everything dj. the live monitor (the live room's way in, with
 * alerts), the djs (tyler too) with the way in for new ones, then every recorded set
 * drawn to scale, filterable by dj, each opening out to its waveform and chat. signed in as the admin, the top
 * bar also links to the dj admin. see website/docs/OPIUM_DEN.md.
 *
 * @returns {JSX.Element} the live section's page.
 */
export default function LiveSectionPage() {
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_JSON_LD) }} />
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
        <div className="flex justify-between pb-4 font-den-mono text-[11px] uppercase">
          <a href={DEN_HOME_URL} className="transition-colors hover:text-den-accent-soft">
            &larr; Opium Den
          </a>
          <div className="flex gap-5">
            <span className="hidden text-den-muted sm:inline">every set recorded, with its chat</span>
            <DjAdminLink />
          </div>
        </div>

        <DjBooth />

        <footer className="mt-12">
          <a href={DEN_HOME_URL} className="font-den-mono text-[11px] uppercase text-den-muted transition-colors hover:text-den-accent-soft">
            Back to the den
          </a>
        </footer>
      </div>
    </main>
  );
}
