import { PRIVACY_NOTES, PRIVACY_PATH } from "@/components/opium-den/denPolicies";
import PolicyPage from "@/components/opium-den/PolicyPage";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "Privacy",
  description: "What the Opium Den's site and app keep about you, and how to have it deleted",
  path: PRIVACY_PATH,
});

export default function PrivacyPage() {
  return <PolicyPage title="Privacy" sections={PRIVACY_NOTES} />;
}
