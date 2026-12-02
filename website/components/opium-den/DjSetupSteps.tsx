import type { ReactNode } from "react";
import { DEN_LINK_CLASS } from "./DenForm";

/**
 * the setup instructions the guide and the booth's checklist share, so they can't say
 * different things. the personal parts (invite, stream password) are the checklist's.
 */

const BUTT_URL = "https://danielnoethen.de/butt/";
const TAILSCALE_DOWNLOAD_URL = "https://tailscale.com/download";
const VB_CABLE_URL = "https://vb-audio.com/Cable/";
const BLACKHOLE_URL = "https://existential.audio/blackhole/";

/** butt's Audio settings, as label and value. */
const BUTT_AUDIO_SETTINGS: [string, ReactNode][] = [
  ["Codec", "MP3"],
  ["Bitrate", "320k"],
  ["Samplerate", "44100"],
  ["Channels", "Stereo"],
];
/** butt's Stream settings. */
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
    <a href={href} target="_blank" rel="noopener noreferrer" className={DEN_LINK_CLASS}>
      {children}
    </a>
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
export function SettingsTable({ where, rows }: { where: string; rows: [string, ReactNode][] }) {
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
 * installing tailscale.
 *
 * @returns {JSX.Element} the paragraph.
 */
export function InstallTailscale() {
  return (
    <p>
      The streaming server isn&apos;t on the open internet; your laptop reaches it over Tailscale, a free private
      network app. <OutLink href={TAILSCALE_DOWNLOAD_URL}>Install Tailscale</OutLink> on your DJ laptop and sign up (a
      Google, Microsoft, GitHub or Apple login works).
    </p>
  );
}

/**
 * getting their master into butt, on windows, mac, or with other dj software.
 *
 * @returns {JSX.Element} the paragraphs.
 */
export function SoundIntoButt() {
  return (
    <>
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
    </>
  );
}

/**
 * the butt settings that are the same for everyone (audio and auto start), and saving them.
 *
 * @returns {JSX.Element} the tables and notes.
 */
export function ButtCommonSettings() {
  return (
    <>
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
    </>
  );
}
