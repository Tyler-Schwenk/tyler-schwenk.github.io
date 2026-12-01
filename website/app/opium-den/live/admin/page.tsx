import type { Metadata } from "next";
import DjAdmin from "@/components/opium-den/DjAdmin";

export const metadata: Metadata = {
  title: "DJ admin",
  robots: { index: false, follow: false },
};

/**
 * tyler's dj admin, in the den: sets, alerts, guest djs, chat and room pictures, for the
 * admin login only. the frame comes from app/opium-den/layout.tsx, the player from the
 * root layout.
 *
 * @returns {JSX.Element} the page.
 */
export default function DjAdminPage() {
  return <DjAdmin />;
}
