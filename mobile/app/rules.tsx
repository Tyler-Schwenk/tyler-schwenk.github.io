import { HOUSE_RULES } from "@/components/opium-den/denPolicies";
import { PolicyScreen } from "~/features/account/AboutScreen";

export default function RulesRoute() {
  return <PolicyScreen sections={HOUSE_RULES} />;
}
