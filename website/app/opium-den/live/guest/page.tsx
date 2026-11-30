import type { Metadata } from "next";
import GuestBooth from "@/components/opium-den/GuestBooth";

export const metadata: Metadata = {
  title: "Guest DJ booth",
  robots: { index: false, follow: false },
};

/**
 * the guest dj booth: their login, then their stream setup, profile and sets. the frame
 * comes from app/opium-den/layout.tsx, the player from the root layout.
 *
 * @returns {JSX.Element} the booth page.
 */
export default function GuestBoothPage() {
  return <GuestBooth />;
}
