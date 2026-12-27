import Link from "next/link";
import { ABOUT_PATH, LIVE_SECTION_PATH } from "@/app/opium-den/djApi";
import { CONTACT_EMAIL, PRIVACY_PATH, RULES_PATH } from "@/components/opium-den/denPolicies";
import { DenLogo } from "@/components/opium-den/DisplayHero";
import { denPageMetadata } from "@/den/denMetadata";
import { SITE_NAME, SITE_URL } from "@/lib/siteMetadata";

export const metadata = denPageMetadata({
  title: "About",
  description: "Just another local internet radio station, born out of the Opium Den in San Diego",
  path: ABOUT_PATH,
});

/** what the station is, under its logo. */
export default function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-8 sm:pt-10">
      <div className="flex pb-12 font-den-mono text-[11px] uppercase">
        <Link href={LIVE_SECTION_PATH} className="transition-colors hover:text-den-accent-soft">
          &larr; Live from the den
        </Link>
      </div>
      <DenLogo playing={false} />
      <div className="mx-auto mt-14 max-w-xl space-y-6 font-[family-name:var(--font-den-wide)] text-[0.875rem] leading-loose sm:text-[0.9375rem]">
        <p>just another local internet radio station.</p>
        <p>
          this was born out of the opium den in San Diego as a place for friends to play music for eachother. I hope the
          live &amp; more long-form nature of this encourages more creativity and intention in sharing music.
        </p>
        <p>
          This will never be for profit and will not have ads or any of that crap. Reach out if you wanna collaborate in
          any capacity!
        </p>
      </div>
      <p className="mt-16 text-center font-den-mono text-[11px] uppercase leading-loose text-den-muted">
        Maintained by{" "}
        <a
          href={SITE_URL}
          className="underline decoration-den-accent underline-offset-2 transition-colors hover:text-den-accent-soft"
        >
          {SITE_NAME}
        </a>
        <br />
        <a
          href={`mailto:${CONTACT_EMAIL}`}
          className="underline decoration-den-accent underline-offset-2 transition-colors hover:text-den-accent-soft"
        >
          {CONTACT_EMAIL}
        </a>
        <br />
        <Link href={RULES_PATH} className="transition-colors hover:text-den-accent-soft">
          House rules
        </Link>
        {" / "}
        <Link href={PRIVACY_PATH} className="transition-colors hover:text-den-accent-soft">
          Privacy
        </Link>
      </p>
    </main>
  );
}
