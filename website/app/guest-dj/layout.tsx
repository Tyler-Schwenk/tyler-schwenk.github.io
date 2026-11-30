import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Guest DJ",
  robots: { index: false, follow: false },
};

/**
 * layout for /guest-dj, which only sends people on to the booth's new address. kept out
 * of search engines.
 *
 * @param {object} props
 * @param {ReactNode} props.children - the redirect page.
 * @returns {JSX.Element} the page.
 */
export default function OldGuestDjLayout({ children }: { children: ReactNode }) {
  return children;
}
