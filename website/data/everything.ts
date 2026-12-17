/** one thing on the /everything list. no href when there's nothing public to link to */
export type EverythingEntry = {
  title: string;
  description: string;
  href?: string;
};

/** a collapsible group on the /everything list */
export type EverythingCategory = {
  id: string;
  title: string;
  description: string;
  entries: EverythingEntry[];
};

export const EVERYTHING_CATEGORIES: EverythingCategory[] = [
  {
    id: "website",
    title: "tyler-schwenk.com",
    description: "this website. next.js, static export on github pages, with the dynamic bits served from fart-pi.",
    entries: [
      { title: "Home world", description: "the home page is a pixel-art world where every section is an 8-bit object you click on. there's a list view too.", href: "/" },
      { title: "Events", description: "parties, meetups and fundraisers, each with its own invite page and rsvp form.", href: "/events" },
      { title: "Disco December invite", description: "invite that plays a hand-drawn video full screen, then hands off to the party details.", href: "/events/disco" },
      { title: "Gallery", description: "photo and video collections from trips and people, served off the pi.", href: "/gallery" },
      { title: "Biking", description: "my bike quiver and why everyone should ride bikes.", href: "/biking" },
      { title: "Pac-Tyler", description: "trying to bike every street in san diego. rides log on my phone and show up on the map within the hour.", href: "/pac-tyler" },
      { title: "The Kitchen", description: "a recipe box anyone can add to from their phone, plus the friends and family cookbook.", href: "/kitchen" },
      { title: "The Garden", description: "what's growing, with a timelapse of it growing.", href: "/garden" },
      { title: "SD Workspaces", description: "rating coffee shops and cafes to work from in san diego.", href: "/sd-workspaces" },
      { title: "Solar Setup", description: "the panels on our roof, how they're monitored, and what it cost.", href: "/solar" },
      { title: "The Kiln", description: "live temperature and every past firing of the house kiln, with notes and photos.", href: "/kiln" },
      { title: "The Console", description: "cad-style drawing of the corner console with a working simulation of the display kiosk.", href: "/console" },
      { title: "Mallard Counter", description: "the mallard counter is to be taken seriously.", href: "/mallard" },
      { title: "Fly Kill Count", description: "the house fly kill scoreboard, with a pile of every fly on the floor.", href: "/flies" },
      { title: "System Monitor", description: "live cpu, memory, temperature, traffic and storage for every machine in the house.", href: "/monitor" },
      { title: "Community Board", description: "a cork board of friends' sites and local orgs.", href: "/community-board" },
      { title: "The Library", description: "books on my shelf you can borrow, and everything I've read by year.", href: "/library" },
      { title: "Round Table", description: "anonymous reddit-style forum. post, comment, vote, no login.", href: "/public-square" },
      { title: "The Opium Den", description: "a self-hosted music library to stream.", href: "/opium-den" },
      { title: "Live from the Opium Den", description: "live dj stream with chat, a booth for guest djs, and every past set recorded.", href: "/opium-den/live" },
      { title: "Inspiration/Misc", description: "things that inspire me, and some older projects.", href: "/projects/others" },
      { title: "Frog button", description: "the frog in the corner goes home. hold it for a qr code of the page you're on." },
      { title: "Analytics", description: "the site counts its own visitors. no third-party tracker, no cookies, no ips stored." },
      { title: "Admin page", description: "one login with tabs for uploads, galleries, moderation, dj sets, the display remote and the speakers." },
      { title: "Dental records", description: "private page with all my dental records from every dentist, shareable with a new one by link." },
      { title: "Military-industrial complex explainer", description: "in progress. an animated diagram of how tax money turns into weapons." },
      { title: "Everything", description: "this page.", href: "/everything" },
    ],
  },
  {
    id: "fart-pi",
    title: "fart-pi (home server)",
    description: "a raspberry pi 5 in the house running the website's backend and everything else.",
    entries: [
      { title: "Website backend", description: "fastapi and one sqlite file. galleries, recipes, the forum, rides, the kiln, dj sets and the rest of the site's live data." },
      { title: "Cloudflare Tunnel", description: "puts the backend on the internet at api.tyler-schwenk.com without opening any ports." },
      { title: "DJ stream", description: "rekordbox on the dj laptop streams to icecast on the pi. starts itself when there's sound, and records every set.", href: "/opium-den/live" },
      { title: "Pac-Tyler updater", description: "picks up new gps rides every hour and recalculates street coverage.", href: "/pac-tyler" },
      { title: "Beszel", description: "system monitoring dashboard." },
      { title: "Monitor agent", description: "every house machine reports its own stats every 30 seconds.", href: "/monitor" },
      { title: "Tailscale", description: "our own tailnet, sharing machines both ways with friends who run home servers." },
      { title: "Peer watch", description: "fart-pi and displaytop watch each other and fix what they can, so the house keeps running while nobody's home." },
      { title: "Backups", description: "nightly copy to displaytop, plus an encrypted nightly offsite backup to a friend's machine." },
    ],
  },
  {
    id: "display",
    title: "displaytop (display kiosk)",
    description: "an old surface laptop running two always-on screens in the living room, powered off the solar battery.",
    entries: [
      { title: "Display kiosk", description: "rotating panels: photos, mallard count, fly kills, system monitor, surf cams.", href: "/console" },
      { title: "Surf cams", description: "live surf cams with the conditions and tide on the other screen." },
      { title: "BPM visualizer", description: "a mic in the room finds the beat of whatever's playing and drives the visuals." },
      { title: "Speaker agent", description: "owns the headphone jack wired to the big speakers, so all the house's sound plays through them." },
      { title: "Bluetooth speaker", description: "phones pair with it like any bluetooth speaker. house sounds duck the music and play over it." },
    ],
  },
  {
    id: "house",
    title: "House automation",
    description: "things the house does by itself, mostly through the big speakers.",
    entries: [
      { title: "Trash reminder", description: "every thursday evening, in matt's voice, and takes over the screens until someone says it's done." },
      { title: "Entrance song", description: "plays an intro song with a countdown to the drop, so you can open the door right on it." },
      { title: "Mallard quacks", description: "every time someone counts a mallard, the house quacks and the screens tick the count up.", href: "/mallard" },
      { title: "Presence", description: "works out who's home via evil nefarious actions." },
      { title: "House ghost", description: "a scary voice greets roommates by name when they get home." },
    ],
  },
  {
    id: "hardware",
    title: "Hardware and builds",
    description: "the physical stuff: things I built, wired up or bolted to the house.",
    entries: [
      { title: "Solar setup", description: "240 watts of panels on the roof charging a battery, built to learn what solar actually costs and where the power goes. it runs the corner console.", href: "/solar" },
      { title: "Corner console", description: "the living room console: the kiosk laptop open on top of a second monitor, running off the solar battery.", href: "/console" },
      { title: "Big speakers", description: "powered speakers wired into the kiosk laptop's headphone jack. every sound the house makes comes out of them." },
      { title: "fart-pi", description: "a raspberry pi 5 on ethernet with an external ssd for the photos, music and dj sets." },
      { title: "Kiln logger", description: "a type k thermocouple through a max31856 amp into a raspberry pi 3b+ (castpi), sending every reading to fart-pi. read-only sd card, so it can lose power any time and just picks back up.", href: "/kiln" },
      { title: "Mallard counter display", description: "a little oled screen on a pi that shows the current mallard count." },
      { title: "Garden timelapse", description: "a camera watching the garden all season. a script pulls the footage off its memory card and stitches it into one video.", href: "/garden" },
      { title: "DJ setup", description: "a ddj-400 and rekordbox, streaming straight to the pi whenever there's sound.", href: "/opium-den/live" },
      { title: "Keg bike", description: "a bike that carries a keg, built with julian, joel and dax. it got lighter as we rode it around fiesta island.", href: "/biking" },
      { title: "The Milk Man", description: "milk crate cargo commuter turned bullhorn aero machine, with my first custom frame bag.", href: "/biking" },
      { title: "Waxed canvas frame bag", description: "custom frame bag for the fart bike. stolen along with the bike shortly after.", href: "/biking" },
    ],
  },
  {
    id: "frogs",
    title: "Frogs and work",
    description: "machine learning for listening to frogs.",
    entries: [
      { title: "Frog work", description: "what the heck I'm doing with those frogs.", href: "/projects/ribbit-radar" },
      { title: "Ribbit Radar", description: "the first ml audio detection system I got working for the california red-legged frog.", href: "https://github.com/Tyler-Schwenk/RibbitRadar" },
      { title: "BirdNET custom classifier suite", description: "automates the whole ml pipeline, from data prep through sweeps, training and evaluation. set a config and click go.", href: "https://github.com/Tyler-Schwenk/BirdNET-CustomClassifierSuite" },
      { title: "Reports for The Nature Conservancy", description: "documentation of the red-legged frog model and a field deployment guide.", href: "https://tnc-conservation-technology.gitbook.io/acoustic-frog-monitoring" },
      { title: "Instinct Environmental", description: "leading software development.", href: "https://instinctenvironmental.com/" },
      { title: "Professional services", description: "my technical consulting site.", href: "https://tylerschwenktechnical.github.io/" },
    ],
  },
  {
    id: "other",
    title: "Other projects",
    description: "everything else.",
    entries: [
      { title: "Trade Routes", description: "peer-to-peer marketplace for trading collectible cards.", href: "https://www.traderoutes.cards/app" },
      { title: "Airbnb campaign finance report", description: "helped a reporter trace airbnb's lobbyists through san diego campaign contributions.", href: "/airbnb-report.html" },
      { title: "RoboSub", description: "autonomous submarine from my college mechatronics club. I built the computer vision model.", href: "https://github.com/Mechatronics-SDSU/Mechatronics-2023" },
      { title: "Hamming code", description: "bit-error correcting circuit built from logic gates.", href: "https://github.com/Tyler-Schwenk/Hamming-Code" },
      { title: "Bird scooter hack", description: "systems programming project with kyle.", href: "https://youtu.be/jTRwxNpFNjA" },
    ],
  },
];
