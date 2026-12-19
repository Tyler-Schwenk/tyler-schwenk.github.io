import Link from "next/link";
import { LIBRARY_PATH } from "@/app/opium-den/libraryApi";

/** the den's way into the music library. */
export default function LibraryLink() {
  return (
    <Link
      href={LIBRARY_PATH}
      className="group mt-4 flex items-center gap-4 border border-den-ink bg-den-raised p-4 transition-colors hover:bg-den-bg"
    >
      <div className="min-w-0 flex-1">
        <span className="block text-2xl font-extrabold tracking-[-0.04em] transition-colors group-hover:text-den-accent-soft">
          The library
        </span>
        <span className="mt-0.5 block text-sm text-den-muted">all the music, by mood. for friends with a login</span>
      </div>
      <span className="shrink-0 text-xl text-den-accent transition-transform group-hover:translate-x-1" aria-hidden="true">
        &rarr;
      </span>
    </Link>
  );
}
