import Link from "next/link";
import Navigation from "@/components/Navigation";
import { EVERYTHING_CATEGORIES, type EverythingEntry } from "@/data/everything";
import { DEFAULT_PREVIEW_IMAGE, pageMetadata } from "@/lib/siteMetadata";

export const metadata = pageMetadata({
  title: "Everything",
  description: "A big list of everything I've built: this website, the home server, the house, and the rest",
  path: "/everything",
  image: DEFAULT_PREVIEW_IMAGE,
});

const LINK_CLASS = "text-blue-700 underline visited:text-purple-800 hover:text-blue-900";

/** a plain list of every project, grouped into categories you can open and close */
export default function Everything() {
  return (
    <>
      <Navigation />
      <main className="min-h-screen bg-[#fffef8] text-black font-serif px-5 pt-24 pb-16">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-3xl font-bold mb-2">Everything</h1>
          <p className="mb-8">
            Everything I&apos;ve made with computers: this website, the home server, the house, and
            whatever else. Click a heading to open it.
          </p>
          {EVERYTHING_CATEGORIES.map((category) => (
            <details key={category.id} open className="mb-6">
              <summary className="cursor-pointer text-xl font-bold">
                {category.title} <span className="font-normal text-gray-500">({category.entries.length})</span>
              </summary>
              <p className="mt-1 mb-3 text-gray-600 italic">{category.description}</p>
              <ul className="list-disc pl-6 space-y-1.5">
                {category.entries.map((entry) => (
                  <li key={entry.title}>
                    <EntryTitle entry={entry} />: {entry.description}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </main>
    </>
  );
}

function EntryTitle({ entry }: { entry: EverythingEntry }) {
  if (!entry.href) return <strong>{entry.title}</strong>;
  // plain files in public/ aren't routes, so they skip Link
  if (entry.href.startsWith("/") && !entry.href.endsWith(".html")) {
    return (
      <Link href={entry.href} className={`font-bold ${LINK_CLASS}`}>
        {entry.title}
      </Link>
    );
  }
  const external = !entry.href.startsWith("/");
  return (
    <a
      href={entry.href}
      className={`font-bold ${LINK_CLASS}`}
      {...(external && { target: "_blank", rel: "noopener noreferrer" })}
    >
      {entry.title}
    </a>
  );
}
