import Link from "next/link";
import { GUEST_GUIDE_PATH, LIVE_SECTION_PATH } from "@/app/opium-den/djApi";
import GuestJoinForm from "@/components/opium-den/GuestJoinForm";
import { DEFAULT_PREVIEW_IMAGE, pageMetadata } from "@/lib/siteMetadata";

export const metadata = pageMetadata({
  title: "DJ in the den",
  description: "Ask to be a guest DJ in the Opium Den: stream live from your own decks, with your own page and sets",
  path: "/opium-den/live/guest/join",
  image: DEFAULT_PREVIEW_IMAGE,
});

/**
 * asking to be a guest dj. the form sends a request tyler approves from the admin page;
 * the setup guide is linked for what comes after. the frame comes from
 * app/opium-den/layout.tsx. see pi/docs/services/dj-stream.md#guest-djs.
 *
 * @returns {JSX.Element} the join page.
 */
export default function GuestJoinPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-24 sm:px-5 sm:pt-28">
      <div className="flex justify-between border-b border-den-ink pb-2.5 font-den-mono text-[11px] uppercase">
        <Link href={LIVE_SECTION_PATH} className="transition-colors hover:text-den-accent-soft">
          &larr; Live from the den
        </Link>
      </div>
      <h1 className="mt-10 text-[2.5rem] font-extrabold leading-none tracking-[-0.045em]">
        DJ in the den<span className="text-den-accent">.</span>
      </h1>
      <p className="mt-6 text-den-muted">
        Stream live into the den&apos;s room from your own decks, wherever you are. Every set gets recorded and lands on
        your own page, with its chat. Ask below and Tyler will let you in; the{" "}
        <Link href={GUEST_GUIDE_PATH} className="border-b border-den-accent text-den-ink transition-colors hover:text-den-accent-soft">
          setup guide
        </Link>{" "}
        has the rest.
      </p>
      <GuestJoinForm />
    </main>
  );
}
