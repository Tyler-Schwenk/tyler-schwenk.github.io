import { PRIVACY_NOTES } from "@/components/opium-den/denPolicies";
import { PolicyScreen } from "~/features/account/AboutScreen";

export default function PrivacyRoute() {
  return <PolicyScreen sections={PRIVACY_NOTES} />;
}
