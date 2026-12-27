import { HOUSE_RULES, RULES_PATH } from "@/components/opium-den/denPolicies";
import PolicyPage from "@/components/opium-den/PolicyPage";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "House rules",
  description: "How to be in the Opium Den's live rooms, and what happens when someone isn't good about it",
  path: RULES_PATH,
});

export default function RulesPage() {
  return <PolicyPage title="House rules" sections={HOUSE_RULES} />;
}
