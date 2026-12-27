import Link from "next/link";
import type { ReactNode } from "react";
import { BOOTH_GUIDE_PATH, BOOTH_JOIN_PATH, BOOTH_PATH, LIVE_SECTION_PATH } from "@/app/opium-den/djApi";
import { ButtCommonSettings, InstallTailscale, SettingsTable, SoundIntoButt } from "@/components/opium-den/DjSetupSteps";
import { buttServerSettings, GOOD_TO_KNOW, GUIDE_INTRO, SETUP_FIXES } from "@/components/opium-den/djSetupText";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "DJ setup guide",
  description: "How to stream a DJ set live into the Opium Den from your own laptop",
  path: BOOTH_GUIDE_PATH,
});

const LINK_CLASS = "border-b border-den-accent text-den-ink transition-colors hover:text-den-accent-soft";

/** butt's settings. the personal ones point at the booth. */
const BUTT_SERVER_SETTINGS = buttServerSettings("your stream password, from your booth", "your handle, no slash");

/**
 * one numbered step of the guide, with an id (#step-n) to link to.
 *
 * @param {object} props
 * @param {number} props.number - its number.
 * @param {string} props.title - its heading.
 * @param {ReactNode} props.children - what to do.
 * @returns {JSX.Element} the step.
 */
function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section id={`step-${number}`} className="mt-12 grid scroll-mt-28 gap-3 sm:grid-cols-[4rem_minmax(0,1fr)]">
      <p className="font-den-mono text-[11px] uppercase text-den-accent">step {number}</p>
      <div className="min-w-0">
        <h2 className="text-lg sm:text-xl">{title}</h2>
        <div className="mt-3 flex flex-col gap-3 leading-relaxed text-den-muted [&_b]:font-semibold [&_b]:text-den-ink">
          {children}
        </div>
      </div>
    </section>
  );
}

/**
 * the dj setup guide: the public overview of setting up and the fixes for when it doesn't
 * work. generic on purpose: the booth's setup checklist (GuestSetup) has the same
 * instructions with their own invite and stream password, and links back here. see
 * pi/docs/services/dj-stream.md#djs for the server side.
 *
 * @returns {JSX.Element} the guide.
 */
export default function GuidePage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
      <div className="flex justify-between border-b border-den-ink pb-2.5 font-den-mono text-[11px] uppercase">
        <Link href={LIVE_SECTION_PATH} className="transition-colors hover:text-den-accent-soft">
          &larr; Live from the den
        </Link>
        <Link href={BOOTH_PATH} className="transition-colors hover:text-den-accent-soft">
          Your booth &rarr;
        </Link>
      </div>

      <h1 className="mt-10 text-3xl leading-tight sm:text-5xl">
        DJ setup<span className="text-den-accent">.</span>
      </h1>
      <p className="mt-6 max-w-2xl text-base leading-relaxed text-den-muted sm:text-[17px]">
        {GUIDE_INTRO}
      </p>

      <section className="mt-10 border border-den-ink bg-den-raised p-5 text-sm leading-relaxed">
        <h2 className="font-den-mono text-[11px] uppercase">Good to know</h2>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-den-muted">
          <li>
            Start by{" "}
            <Link href={BOOTH_JOIN_PATH} className={LINK_CLASS}>
              making your DJ account
            </Link>
            . Tyler approves it, and your booth&apos;s Setup tab has all of this as a checklist, with your own settings
            to copy.
          </li>
          {GOOD_TO_KNOW.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </section>

      <Step number={1} title="Get on the den's network">
        <InstallTailscale />
        <p>
          Then open the <b>Tailscale invite</b> in your booth (or your &quot;you&apos;re in&quot; email) and accept
          it. It adds the den&apos;s server, <b>fart-pi</b>, to your Tailscale, and gives it access to nothing of
          yours. No invite in your booth yet? Tyler adds it; give him a nudge.
        </p>
      </Step>

      <Step number={2} title="Get your sound to butt">
        <SoundIntoButt />
      </Step>

      <Step number={3} title="Set up butt">
        <p>
          In butt&apos;s Settings, add a server (Main, Server, Add) and fill in the rest. Your stream password and
          handle are in your <Link href={BOOTH_PATH} className={LINK_CLASS}>booth</Link>, under Setup, ready to
          copy.
        </p>
        <SettingsTable where="Main > Server > Add" rows={BUTT_SERVER_SETTINGS} />
        <ButtCommonSettings />
      </Step>

      <Step number={4} title="Check it">
        <p>
          Play something. butt&apos;s meter moves, and after about five seconds it connects. Within a few seconds more
          your booth says <b>You&apos;re on air</b>, and the live section shows your name on the decks. Stop for a
          minute and butt disconnects; if it ran over two minutes, the set&apos;s on your page.
        </p>
      </Step>

      <Step number={5} title="While you're on">
        <p>
          Your booth can give the live set a cover, and send one &quot;I&apos;m live&quot; email per set to everyone
          signed up for alerts (you see how many, never who). Its subject and message become the set&apos;s title and
          description. After, title, describe, cover or delete any of your sets, and fill in your name, photo, bio
          and links: they&apos;re what people see when they click your name.
        </p>
      </Step>

      <section className="mt-14 border-t border-den-ink pt-6">
        <h2 className="text-lg sm:text-xl">If it doesn&apos;t work</h2>
        <dl className="mt-4 flex flex-col gap-4 text-sm leading-relaxed">
          {SETUP_FIXES.map(({ problem, fix }) => (
            <div key={problem}>
              <dt className="font-semibold">{problem}</dt>
              <dd className="text-den-muted">{fix}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
