import Link from "next/link";
import type { ReactNode } from "react";
import { BOOTH_GUIDE_PATH, BOOTH_JOIN_PATH, BOOTH_PATH, DJ_STREAM_SERVER, LIVE_SECTION_PATH } from "@/app/opium-den/djApi";
import GuestOnboardingTrack from "@/components/opium-den/GuestOnboardingTrack";
import { DEFAULT_PREVIEW_IMAGE, pageMetadata } from "@/lib/siteMetadata";

export const metadata = pageMetadata({
  title: "DJ setup guide",
  description: "How to stream a DJ set live into the Opium Den from your own laptop",
  path: BOOTH_GUIDE_PATH,
  image: DEFAULT_PREVIEW_IMAGE,
});

const LINK_CLASS = "border-b border-den-accent text-den-ink transition-colors hover:text-den-accent-soft";
const BUTT_URL = "https://danielnoethen.de/butt/";
const TAILSCALE_DOWNLOAD_URL = "https://tailscale.com/download";
const VB_CABLE_URL = "https://vb-audio.com/Cable/";
const BLACKHOLE_URL = "https://existential.audio/blackhole/";

/** butt's settings, as label and value. the personal ones point at the booth. */
const BUTT_SERVER_SETTINGS: [string, ReactNode][] = [
  ["Type", "Icecast"],
  ["Address", DJ_STREAM_SERVER.host],
  ["Port", String(DJ_STREAM_SERVER.port)],
  ["Password", "your stream password, from your booth"],
  ["Icecast mountpoint", "your handle, no slash"],
  ["Icecast user", DJ_STREAM_SERVER.user],
];
const BUTT_AUDIO_SETTINGS: [string, ReactNode][] = [
  ["Codec", "MP3"],
  ["Bitrate", "320k"],
  ["Samplerate", "44100"],
  ["Channels", "Stereo"],
];
const BUTT_STREAM_SETTINGS: [string, ReactNode][] = [
  ["Start streaming if signal is present for", "5 seconds"],
  ["Stop streaming if signal is absent for", "60 seconds"],
];

/**
 * an external link, opening in a new tab.
 *
 * @param {object} props
 * @param {string} props.href - where it goes.
 * @param {ReactNode} props.children - the text.
 * @returns {JSX.Element} the link.
 */
function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
      {children}
    </a>
  );
}

/**
 * one numbered step of the guide, with an id (#step-n) the onboarding track links to.
 *
 * @param {object} props
 * @param {number} props.number - its number.
 * @param {string} props.title - its heading.
 * @param {ReactNode} props.children - what to do.
 * @returns {JSX.Element} the step.
 */
function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section id={`step-${number}`} className="mt-12 grid scroll-mt-28 gap-3 sm:grid-cols-[3rem_minmax(0,1fr)]">
      <p className="font-den-mono text-[11px] uppercase text-den-accent">step {number}</p>
      <div className="min-w-0">
        <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
        <div className="mt-3 flex flex-col gap-3 leading-relaxed text-den-muted [&_b]:font-semibold [&_b]:text-den-ink">
          {children}
        </div>
      </div>
    </section>
  );
}

/**
 * a block of butt settings, label and value per row.
 *
 * @param {object} props
 * @param {string} props.where - where in butt they are.
 * @param {[string, ReactNode][]} props.rows - the settings.
 * @returns {JSX.Element} the table.
 */
function SettingsTable({ where, rows }: { where: string; rows: [string, ReactNode][] }) {
  return (
    <div>
      <p className="font-den-mono text-[11px] uppercase text-den-ink">{where}</p>
      <dl className="mt-1.5 border-t border-den-ink">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-den-line py-2 text-sm">
            <dt>{label}</dt>
            <dd className="font-den-mono text-den-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * the dj setup guide: everything a new dj needs to go from approved to on air, so tyler
 * doesn't have to walk each one through it. generic on purpose: their own stream
 * password and tailscale invite are in their booth, which links back here. see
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

      <h1 className="mt-10 text-[2.75rem] font-extrabold leading-[0.9] tracking-[-0.05em] sm:text-6xl">
        DJ setup<span className="text-den-accent">.</span>
      </h1>
      <p className="mt-6 max-w-2xl text-base leading-relaxed text-den-muted sm:text-[17px]">
        You play on your own decks, a small free app called butt sends what you play to the den&apos;s streaming
        server, and the site does the rest: it plays you live in the room with your name on it, records the set, and
        puts it on your page. Setup takes about twenty minutes, once.
      </p>

      <GuestOnboardingTrack />

      <section className="mt-10 border border-den-ink bg-den-raised p-5 text-sm leading-relaxed">
        <h2 className="font-den-mono text-[11px] uppercase">Good to know</h2>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-den-muted">
          <li>
            You need to be approved first.{" "}
            <Link href={BOOTH_JOIN_PATH} className={LINK_CLASS}>
              Ask to join
            </Link>{" "}
            if you haven&apos;t.
          </li>
          <li>
            butt goes live by itself when there&apos;s sound and stops after a minute of quiet, so practicing is going
            live. Every session over two minutes gets recorded and shows on your page. You can delete any of them from
            your booth, or start butt by hand if you&apos;d rather choose.
          </li>
          <li>
            Someone else being on doesn&apos;t stop you: you get your own live room next to theirs, and listeners can join
            either.
          </li>
          <li>Listeners hear you about 5 to 15 seconds behind the decks.</li>
        </ul>
      </section>

      <Step number={1} title="Get on the den's network">
        <p>
          The streaming server isn&apos;t on the open internet; your laptop reaches it over Tailscale, a free private
          network app. <OutLink href={TAILSCALE_DOWNLOAD_URL}>Install Tailscale</OutLink> on your DJ laptop and sign
          up (a Google, Microsoft, GitHub or Apple login works).
        </p>
        <p>
          Then open the <b>Tailscale invite</b> in your booth (or your &quot;you&apos;re in&quot; email) and accept
          it. It adds the den&apos;s server, <b>fart-pi</b>, to your Tailscale, and gives it access to nothing of
          yours. No invite in your booth yet? Tyler adds it; give him a nudge.
        </p>
      </Step>

      <Step number={2} title="Get your sound to butt">
        <p>
          Get <OutLink href={BUTT_URL}>butt</OutLink> (free, Windows and Mac). butt streams whatever comes into the
          audio device you pick, so the job is getting your master into one it can hear.
        </p>
        <p>
          <b>Windows with rekordbox:</b> in Preferences, Audio, turn on <b>PC MASTER OUT</b>. Your master now plays on
          your controller and on the laptop&apos;s own output too. In butt, pick that output device; butt can listen
          to output devices on Windows. If its meter doesn&apos;t move, install{" "}
          <OutLink href={VB_CABLE_URL}>VB-CABLE</OutLink>, send the master to &quot;CABLE Input&quot;, and pick
          &quot;CABLE Output&quot; in butt.
        </p>
        <p>
          <b>Mac:</b> install <OutLink href={BLACKHOLE_URL}>BlackHole 2ch</OutLink>. In Audio MIDI Setup, add a{" "}
          <b>Multi-Output Device</b> with your speakers or headphones and BlackHole ticked, and make it the Mac&apos;s
          output (System Settings, Sound). With rekordbox, turn on PC MASTER OUT as above. In butt, pick BlackHole 2ch.
        </p>
        <p>
          <b>Other DJ software</b> (Serato, Traktor, djay, VirtualDJ) works the same way: send the master to an output
          butt can hear.
        </p>
      </Step>

      <Step number={3} title="Set up butt">
        <p>
          In butt&apos;s Settings, add a server (Main, Server, Add) and fill in the rest. Your stream password and
          handle are in your <Link href={BOOTH_PATH} className={LINK_CLASS}>booth</Link>, under &quot;Your
          stream&quot;, ready to copy.
        </p>
        <SettingsTable where="Main > Server > Add" rows={BUTT_SERVER_SETTINGS} />
        <p>
          Once the server info&apos;s in, click <b>ADD</b> at the bottom of that window so butt keeps the server.
        </p>
        <SettingsTable where="Audio" rows={BUTT_AUDIO_SETTINGS} />
        <SettingsTable where="Stream (tick both)" rows={BUTT_STREAM_SETTINGS} />
        <p>
          <b>Then hit Save</b> (Main tab, under Settings). butt doesn&apos;t save on its own, so skip this and it
          forgets everything next time you open it.
        </p>
        <p>
          The signal threshold (Audio tab, -50 dB by default) is what counts as sound. Leave butt running and it
          follows your decks.
        </p>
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
        <h2 className="text-2xl font-bold tracking-tight">If it doesn&apos;t work</h2>
        <dl className="mt-4 flex flex-col gap-4 text-sm leading-relaxed">
          <div>
            <dt className="font-semibold">butt can&apos;t connect at all</dt>
            <dd className="text-den-muted">
              Tailscale is off on your laptop, or the invite wasn&apos;t accepted. With Tailscale on,
              fart-pi should be in its list of machines.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">butt says 401 or the password&apos;s wrong</dt>
            <dd className="text-den-muted">
              Copy the stream password from your booth again (not your login password), and check the mountpoint is
              your handle with no slash. If you made a new stream password, butt needs that one.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">&quot;too many sources connected&quot;</dt>
            <dd className="text-den-muted">Someone else is on air. butt keeps trying; you go on when they stop.</dd>
          </div>
          <div>
            <dt className="font-semibold">butt&apos;s meter doesn&apos;t move</dt>
            <dd className="text-den-muted">It&apos;s listening to the wrong device. Go back over step 2.</dd>
          </div>
          <div>
            <dt className="font-semibold">Still stuck, or forgot your password</dt>
            <dd className="text-den-muted">Message Tyler. He can reset your login password from his end.</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}
