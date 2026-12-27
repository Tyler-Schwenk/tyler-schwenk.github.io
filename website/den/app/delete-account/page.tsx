import { DELETE_ACCOUNT_PATH, DELETING_AN_ACCOUNT } from "@/components/opium-den/denPolicies";
import PolicyPage from "@/components/opium-den/PolicyPage";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = denPageMetadata({
  title: "Delete your account",
  description: "How to delete your Opium Den account, what goes with it, and what's kept",
  path: DELETE_ACCOUNT_PATH,
});

export default function DeleteAccountPage() {
  return <PolicyPage title="Delete your account" sections={DELETING_AN_ACCOUNT} />;
}
