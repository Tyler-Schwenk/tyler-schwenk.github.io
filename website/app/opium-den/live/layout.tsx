import type { ReactNode } from "react";

/** the live section's look: 80s hi-fi gear with green displays (.den-hifi in globals.css), over the den's own frame. */
export default function LiveSectionLayout({ children }: { children: ReactNode }) {
  return <div className="den-hifi min-h-[inherit] bg-den-bg text-den-ink">{children}</div>;
}
