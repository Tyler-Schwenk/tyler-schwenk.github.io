import type { Metadata } from "next";
import { Michroma, VT323 } from "next/font/google";
import type { ReactNode } from "react";
import "./den.css";
import PageViewTracker from "@/components/analytics/PageViewTracker";
import DenMenu from "@/components/opium-den/DenMenu";
import DenPlayerProvider from "@/components/opium-den/DenPlayerProvider";
import { DEN_PREVIEW_IMAGE, DEN_SITE_NAME } from "@/den/denMetadata";
import { DEN_SITE_URL, SITE_NAME, SITE_URL } from "@/lib/siteMetadata";

// the variable names are the ones globals.css and hifi.module.css use, shared with the main site
const wide = Michroma({ weight: "400", subsets: ["latin"], variable: "--font-den-wide" });
const vcr = VT323({ weight: "400", subsets: ["latin"], variable: "--font-gallery-text" });

// where these pages' views were counted before they moved here, so their numbers carry on
const ANALYTICS_PATH_PREFIX = "/opium-den/live";

const TITLE = "Opium Den: live DJ sets";
const DESCRIPTION =
  "Live DJ sets streamed from the Opium Den, with a chat to hang out in and every past set recorded";

export const metadata: Metadata = {
  metadataBase: new URL(DEN_SITE_URL),
  title: { default: TITLE, template: `%s | ${DEN_SITE_NAME}` },
  description: DESCRIPTION,
  applicationName: DEN_SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  openGraph: {
    type: "website",
    locale: "en_US",
    url: DEN_SITE_URL,
    siteName: DEN_SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    images: [DEN_PREVIEW_IMAGE],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [DEN_PREVIEW_IMAGE.url] },
  icons: { icon: "/images/favicon/icon.png", apple: "/images/favicon/apple-touch-icon.png" },
};

/** opiumden.live's frame: the player, the menu and the hi-fi look (.den-hifi in globals.css) around every page. */
export default function DenRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth" data-scroll-behavior="smooth">
      <body className={`${wide.variable} ${vcr.variable} antialiased`}>
        <PageViewTracker pathPrefix={ANALYTICS_PATH_PREFIX} />
        <DenPlayerProvider>
          {/* one screen tall, less the player bar the body is padded for, so short pages (the room) don't scroll */}
          <div className="den-hifi overflow-x-clip min-h-[calc(100dvh-var(--den-bar-clearance,0px))] bg-den-bg text-den-ink">
            <DenMenu />
            {children}
          </div>
        </DenPlayerProvider>
      </body>
    </html>
  );
}
