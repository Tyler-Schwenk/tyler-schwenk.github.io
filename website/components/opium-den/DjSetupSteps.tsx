import {
  ADD_SERVER,
  BUTT_AUDIO_SETTINGS,
  BUTT_STREAM_SETTINGS,
  INSTALL_TAILSCALE,
  SAVE_BUTT,
  SOUND_INTO_BUTT,
  type RichText,
  type SettingsRow,
} from "./djSetupText";
import { DEN_LINK_CLASS } from "./DenForm";

/** the setup instructions the guide and the booth's checklist share. the words are in djSetupText.ts, for the phone app too. */

function Rich({ text }: { text: RichText }) {
  return (
    <p>
      {text.map((run, i) => {
        if (typeof run === "string") return run;
        if ("bold" in run) return <b key={i}>{run.bold}</b>;
        return (
          <a key={i} href={run.url} target="_blank" rel="noopener noreferrer" className={DEN_LINK_CLASS}>
            {run.link}
          </a>
        );
      })}
    </p>
  );
}

/** a block of butt settings, and where in butt they are. */
export function SettingsTable({ where, rows }: { where: string; rows: SettingsRow[] }) {
  return (
    <div>
      <p className="font-den-mono text-[11px] uppercase text-den-ink">{where}</p>
      <dl className="mt-1.5 border-t border-den-ink">
        {rows.map(({ label, value }) => (
          <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-den-line py-2 text-sm">
            <dt>{label}</dt>
            <dd className="font-den-mono text-den-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function InstallTailscale() {
  return <Rich text={INSTALL_TAILSCALE} />;
}

export function SoundIntoButt() {
  return SOUND_INTO_BUTT.map((text, i) => <Rich key={i} text={text} />);
}

/** the butt settings that are the same for everyone (audio and auto start), and saving them. */
export function ButtCommonSettings() {
  return (
    <>
      <Rich text={ADD_SERVER} />
      <SettingsTable where="Audio" rows={BUTT_AUDIO_SETTINGS} />
      <SettingsTable where="Stream (tick both)" rows={BUTT_STREAM_SETTINGS} />
      {SAVE_BUTT.map((text, i) => (
        <Rich key={i} text={text} />
      ))}
    </>
  );
}
