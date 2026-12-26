import type { Metadata } from "next";
import { Instrument_Sans, Instrument_Serif, Inter, Inter_Tight, Press_Start_2P, Caveat, Newsreader, DM_Sans, Geist_Mono, Archivo_Black, JetBrains_Mono, Libre_Caslon_Display, Libre_Caslon_Text, IBM_Plex_Mono, Ultra, Shrikhand, Bowlby_One, Courier_Prime, Gochi_Hand, Caprasimo, Orbitron, League_Spartan, VT323, Doto, Michroma } from "next/font/google";
import "./globals.css";
import PageViewTracker from "@/components/analytics/PageViewTracker";
import DenPlayerProvider from "@/components/opium-den/DenPlayerProvider";
import { DEFAULT_PREVIEW_IMAGE, SITE_NAME, SITE_URL } from "@/lib/siteMetadata";

// only Press Start 2P (the homepage/nav pixel font) is preloaded. everything
// below is section-specific, and a root-layout preload would make every page
// download it up front. with preload off the browser only fetches a font
// once a page actually renders text in it.
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  preload: false,
});

const pressStart2P = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-press-start",
});

const caveat = Caveat({
  subsets: ["latin"],
  variable: "--font-caveat",
  preload: false,
});

// The Kitchen section uses its own retro desktop-OS design system (see
// website/docs/themes/cookbook.md) with a dedicated serif/sans/mono stack.
const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-kitchen-serif",
  preload: false,
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-kitchen-sans",
  preload: false,
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-kitchen-mono",
  preload: false,
});

// Round Table (/public-square) uses the neobrutalism design system (see
// website/docs/themes/neobrutalism.md) -- a heavy display font for its
// shouty headings, plus a dedicated mono for tags/timestamps. Body/UI text
// reuses the site's existing Inter font (--font-inter above).
const archivoBlack = Archivo_Black({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-neo-display",
  preload: false,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-neo-mono",
  preload: false,
});

// The kiln page (/kiln) has a quiet ceramics catalog look: a tall display serif for
// headings and a plain grotesque for everything else (see website/docs/KILN.md).
const kilnDisplay = Instrument_Serif({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-kiln-display",
  preload: false,
});

const kilnText = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-kiln-text",
  preload: false,
});

// The garden page (/garden) borrows from old seed catalogs and herbarium
// labels: Caslon for display and running text, a typewriter-ish mono for data.
const caslonDisplay = Libre_Caslon_Display({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-garden-display",
  preload: false,
});

const caslonText = Libre_Caslon_Text({
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-garden-text",
  preload: false,
});

const plexMono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-garden-mono",
  preload: false,
});

// the disco december invite (/events/disco) matches the fat ball-terminal slab
// serif from the invite video (see website/docs/DISCO_INVITE.md).
const discoDisplay = Ultra({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-disco",
  preload: false,
});

// the invite's flier pairs it with a 70s brush script for its labels, like the
// "Featuring:" lines on old disco fliers
const discoScript = Shrikhand({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-disco-script",
  preload: false,
});

// the events pages (/events and the plain event pages) are a two-ink riso zine:
// a fat poster face for headlines, a typewriter for body text, and handwriting
// for the scribbled notes (see website/docs/EVENTS.md).
const zineDisplay = Bowlby_One({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-zine-display",
  preload: false,
});

const zineMono = Courier_Prime({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-zine-mono",
  preload: false,
});

const zineHand = Gochi_Hand({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-zine-hand",
  preload: false,
});

// the opium den's seismograph look (website/docs/OPIUM_DEN.md): a tight grotesque for
// everything, with jetbrains mono (--font-neo-mono above) for times and labels
const denSans = Inter_Tight({
  subsets: ["latin"],
  variable: "--font-den-sans",
  preload: false,
});

// the coffee shop page (/sd-workspaces): a soft, chunky face like a hand-painted cafe sign
const cafeDisplay = Caprasimo({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-cafe-display",
  preload: false,
});

// the gallery (/gallery) looks like an 80s movie intro: a wide techno face for the laser
// title, a heavy geometric for the chrome and neon ones, and vcr on-screen text for the rest
// (see website/docs/GALLERY.md).
const galleryFeature = Orbitron({
  weight: "900",
  subsets: ["latin"],
  variable: "--font-gallery-feature",
  preload: false,
});

const galleryChrome = League_Spartan({
  weight: "900",
  subsets: ["latin"],
  variable: "--font-gallery-chrome",
  preload: false,
});

const galleryText = VT323({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-gallery-text",
  preload: false,
});

// the live section's (/opium-den/live) dot matrix display. its smaller text is VT323 above
const denDot = Doto({
  weight: "900",
  subsets: ["latin"],
  variable: "--font-den-dot",
  preload: false,
});

// the wide lettering printed on 80s hi-fi displays, for its labels
const denWide = Michroma({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-den-wide",
  preload: false,
});

const DEFAULT_TITLE = "Tyler Schwenk - Personal Website";
const TITLE_TEMPLATE = "%s | Tyler Schwenk";
const DEFAULT_DESCRIPTION =
  "Lots of fun projects on here. Welcome to the small web";
const KEYWORDS = [
  "software developer",
  "full-stack",
  "sustainable development",
  "machine learning",
  "web development",
  "Next.js",
  "TypeScript",
];

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: TITLE_TEMPLATE,
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  alternates: {
    canonical: "/",
  },
  keywords: KEYWORDS,
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_PREVIEW_IMAGE],
  },
  twitter: {
    card: "summary",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_PREVIEW_IMAGE.url],
  },
  robots: {
    index: true,
    follow: true,
  },
};

/**
 * Root layout for the site shell. Sends each page view to the site's analytics, and holds the opium den's player, so a set or the live
 * stream keeps playing (with its bar along the bottom) wherever you go on the site.
 *
 * @param {Readonly<{ children: React.ReactNode }>} props - Layout properties.
 * @returns {JSX.Element} Root HTML layout wrapper.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth" data-scroll-behavior="smooth">
      <head>
        <link rel="icon" href="/images/favicon/favicon.ico" sizes="any" />
        <link rel="icon" href="/images/favicon/favicon-16x16.png" type="image/png" sizes="16x16" />
        <link rel="icon" href="/images/favicon/favicon-32x32.png" type="image/png" sizes="32x32" />
        <link rel="apple-touch-icon" href="/images/favicon/apple-touch-icon.png" />
        <link rel="manifest" href="/images/favicon/site.webmanifest" />
      </head>
      <body className={`${kilnDisplay.variable} ${kilnText.variable} ${inter.variable} ${pressStart2P.variable} ${caveat.variable} ${newsreader.variable} ${dmSans.variable} ${geistMono.variable} ${archivoBlack.variable} ${jetbrainsMono.variable} ${caslonDisplay.variable} ${caslonText.variable} ${plexMono.variable} ${discoDisplay.variable} ${discoScript.variable} ${zineDisplay.variable} ${zineMono.variable} ${zineHand.variable} ${denSans.variable} ${cafeDisplay.variable} ${galleryFeature.variable} ${galleryChrome.variable} ${galleryText.variable} ${denDot.variable} ${denWide.variable} font-sans antialiased`}>
        <PageViewTracker />
        <DenPlayerProvider>{children}</DenPlayerProvider>
      </body>
    </html>
  );
}
