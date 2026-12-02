import Link from "next/link";
import { djProfilePath, type DjGuest } from "@/app/opium-den/djApi";

/**
 * a guest dj's name, linking to their public page. used in the den's bylines (DjLinks: the live
 * monitor, the set list, a set's page), so anyone can click through to who's playing.
 *
 * @param {object} props
 * @param {DjGuest} props.dj - the guest dj.
 * @param {string} [props.className] - extra classes, for the byline's weight.
 * @returns {JSX.Element} the link.
 */
export default function DjLink({ dj, className = "" }: { dj: DjGuest; className?: string }) {
  return (
    <Link
      href={djProfilePath(dj.handle)}
      className={`underline decoration-den-accent underline-offset-2 transition-colors hover:text-den-accent-soft ${className}`}
    >
      {dj.name}
    </Link>
  );
}
