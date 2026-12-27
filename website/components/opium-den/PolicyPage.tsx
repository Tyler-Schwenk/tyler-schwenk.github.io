import Link from "next/link";
import { ABOUT_PATH } from "@/app/opium-den/djApi";
import type { PolicySection } from "./denPolicies";

/** the house rules or the privacy notes, as a page. the phone app shows the same words. */
export default function PolicyPage({ title, sections }: { title: string; sections: PolicySection[] }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-8 sm:px-8 sm:pt-10">
      <Link href={ABOUT_PATH} className="font-den-mono text-[11px] uppercase transition-colors hover:text-den-accent-soft">
        &larr; About
      </Link>
      <h1 className="mt-12 text-3xl font-bold tracking-tight">{title}</h1>
      {sections.map(({ heading, paragraphs }) => (
        <section key={heading} className="mt-10">
          <h2 className="text-lg font-semibold">{heading}</h2>
          {paragraphs.map((paragraph) => (
            <p key={paragraph} className="mt-3 leading-relaxed text-den-muted">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </main>
  );
}
