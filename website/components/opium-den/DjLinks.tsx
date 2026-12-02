import { Fragment } from "react";
import { DJ_B2B_SEPARATOR, djsOn, type DjCredits } from "@/app/opium-den/djApi";
import DjLink from "./DjLink";

/**
 * everyone who played a set (or is on a stream), each name linking to their page, like
 * "Tyler b2b Tracepoint". renders nothing when it has no djs.
 *
 * @param {object} props
 * @param {DjCredits} props.credits - the set or live stream.
 * @param {string} [props.className] - extra classes for each link.
 * @returns {JSX.Element} the links.
 */
export default function DjLinks({ credits, className }: { credits: DjCredits; className?: string }) {
  return (
    <>
      {djsOn(credits).map((dj, index) => (
        <Fragment key={dj.id}>
          {index > 0 && DJ_B2B_SEPARATOR}
          <DjLink dj={dj} className={className} />
        </Fragment>
      ))}
    </>
  );
}
