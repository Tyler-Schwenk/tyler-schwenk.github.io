import type { ReactNode } from "react";
import type { DjGuestMe } from "@/app/opium-den/djApi";
import { MissingAccount } from "~/features/account/AccountScreen";
import { useLoggedIn, useSession } from "~/session/session";
import { BecomeDj } from "./BecomeDj";

/** a booth page, or the way in for someone who hasn't got a dj account. */
export function WithDj({ children }: { children: (dj: DjGuestMe) => ReactNode }) {
  const member = useSession((state) => state.member);
  const loggedIn = useLoggedIn();
  if (loggedIn && member === null) return <MissingAccount />;
  if (!member?.dj) return <BecomeDj />;
  return children(member.dj);
}
