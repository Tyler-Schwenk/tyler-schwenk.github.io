import type { Metadata } from "next";
import type { ReactNode } from "react";

// private records: kept out of search engines, and share links never leak through a referrer
export const metadata: Metadata = {
  title: "Dental records",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * layout for /dental: no indexing, no referrer.
 *
 * @param props.children - the page.
 */
export default function DentalLayout({ children }: { children: ReactNode }) {
  return children;
}
