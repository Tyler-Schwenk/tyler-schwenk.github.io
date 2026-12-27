import { Suspense } from "react";
import { MEMBER_RESET_PATH } from "@/app/opium-den/djApi";
import MemberPasswordReset from "@/components/opium-den/MemberPasswordReset";
import { denPageMetadata } from "@/den/denMetadata";

export const metadata = {
  ...denPageMetadata({
    title: "New password",
    description: "Set a new password for your Opium Den profile",
    path: MEMBER_RESET_PATH,
  }),
  robots: { index: false },
};

/** where the app's password emails link to. phones with the app open it there instead. it reads the query on the client, so it sits in Suspense. */
export default function ResetPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
      <Suspense>
        <MemberPasswordReset />
      </Suspense>
    </main>
  );
}
