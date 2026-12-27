import { DJ_STREAM_SERVER } from "@/app/opium-den/djApi";

/**
 * the dj setup instructions, as text the site's booth and guide and the phone app all draw, so
 * they can't say different things. the personal parts (invite, stream password) are each
 * booth's own.
 */

/** a run of text, some of it bold or a link. */
export type RichText = (string | { bold: string } | { link: string; url: string })[];

export type SettingsRow = { label: string; value: string };

export const INSTALL_TAILSCALE: RichText = [
  "The streaming server isn't on the open internet; your laptop reaches it over Tailscale, a free private network app. ",
  { link: "Install Tailscale", url: "https://tailscale.com/download" },
  " on your DJ laptop and sign up (a Google, Microsoft, GitHub or Apple login works).",
];

/** getting their master into butt, on windows, mac, or with other dj software. */
export const SOUND_INTO_BUTT: RichText[] = [
  [
    "Get ",
    { link: "butt", url: "https://danielnoethen.de/butt/" },
    " (free, Windows and Mac). butt streams whatever comes into the audio device you pick, so the job is getting your master into one it can hear.",
  ],
  [
    { bold: "Windows with rekordbox:" },
    " in Preferences, Audio, turn on ",
    { bold: "PC MASTER OUT" },
    ". Your master now plays on your controller and on the laptop's own output too. In butt, pick that output device; butt can listen to output devices on Windows. If its meter doesn't move, install ",
    { link: "VB-CABLE", url: "https://vb-audio.com/Cable/" },
    ', send the master to "CABLE Input", and pick "CABLE Output" in butt.',
  ],
  [
    { bold: "Mac:" },
    " install ",
    { link: "BlackHole 2ch", url: "https://existential.audio/blackhole/" },
    ". In Audio MIDI Setup, add a ",
    { bold: "Multi-Output Device" },
    " with your speakers or headphones and BlackHole ticked, and make it the Mac's output (System Settings, Sound). With rekordbox, turn on PC MASTER OUT as above. In butt, pick BlackHole 2ch.",
  ],
  [
    { bold: "Other DJ software" },
    " (Serato, Traktor, djay, VirtualDJ) works the same way: send the master to an output butt can hear.",
  ],
];

/** butt's server settings, for whoever's looking. */
export function buttServerSettings(password: string, mount: string): SettingsRow[] {
  return [
    { label: "Type", value: "Icecast" },
    { label: "Address", value: DJ_STREAM_SERVER.host },
    { label: "Port", value: String(DJ_STREAM_SERVER.port) },
    { label: "Password", value: password },
    { label: "Icecast mountpoint", value: mount },
    { label: "Icecast user", value: DJ_STREAM_SERVER.user },
  ];
}

/** the butt settings that are the same for everyone, and saving them. */
export const ADD_SERVER: RichText = ["Once the server info's in, click ", { bold: "ADD" }, " at the bottom of that window so butt keeps the server."];
export const BUTT_AUDIO_SETTINGS: SettingsRow[] = [
  { label: "Codec", value: "MP3" },
  { label: "Bitrate", value: "320k" },
  { label: "Samplerate", value: "44100" },
  { label: "Channels", value: "Stereo" },
];
export const BUTT_STREAM_SETTINGS: SettingsRow[] = [
  { label: "Start streaming if signal is present for", value: "5 seconds" },
  { label: "Stop streaming if signal is absent for", value: "60 seconds" },
];
export const SAVE_BUTT: RichText[] = [
  [
    { bold: "Then hit Save" },
    " (Main tab, under Settings). butt doesn't save on its own, so skip this and it forgets everything next time you open it.",
  ],
  ["The signal threshold (Audio tab, -50 dB by default) is what counts as sound. Leave butt running and it follows your decks."],
];

export const TEST_BUTT =
  "To test it, with Tailscale on, press butt's play button. This ticks itself once butt connects. That's live, but anything under two minutes isn't kept.";
export const PLAY_FIRST_SET =
  "Play something. butt goes live by itself after about five seconds of sound, and the booth says you're on air. Stop for a minute and it ends; if it ran over two minutes, the set's on your page.";

export const GUIDE_INTRO =
  "You play on your own decks, a small free app called butt sends what you play to the den's streaming server, and the den does the rest: it plays you live in the room with your name on it, records the set, and puts it on your page. Setup takes about twenty minutes, once.";

export const GOOD_TO_KNOW = [
  "Installing Tailscale and getting your sound into butt can be done in any order, even before you're approved. The invite and butt's server settings come after.",
  "butt goes live by itself when there's sound and stops after a minute of quiet, so practicing is going live. Every session over two minutes gets recorded and shows on your page. You can delete any of them from your booth, or start butt by hand if you'd rather choose.",
  "Someone else being on doesn't stop you: you get your own live room next to theirs, and listeners can join either.",
  "Listeners hear you about 5 to 15 seconds behind the decks.",
];

export const SETUP_FIXES: { problem: string; fix: string }[] = [
  {
    problem: "butt can't connect at all",
    fix: "Tailscale is off on your laptop, or the invite wasn't accepted. With Tailscale on, fart-pi should be in its list of machines.",
  },
  {
    problem: "butt says 401 or the password's wrong",
    fix: "Copy the stream password from your booth again (not your login password), and check the mountpoint is your handle with no slash. If you made a new stream password, butt needs that one.",
  },
  {
    problem: '"too many sources connected"',
    fix: "Four DJs are on air already, which is the most at once. butt keeps trying; you go on when one stops.",
  },
  { problem: "butt's meter doesn't move", fix: "It's listening to the wrong device. Go back over getting your sound to butt." },
  { problem: "Forgot your password", fix: '"Forgot your password?" on the log in emails you a link to set a new one.' },
  { problem: "Still stuck", fix: "Message Tyler." },
];
