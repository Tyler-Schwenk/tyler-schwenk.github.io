import Image from "next/image";
import ActivityStatsPanel from "@/components/pac-tyler/ActivityStatsPanel";
import PacTylerCoverage from "@/components/pac-tyler/PacTylerCoverage";
import PacTylerMap from "@/components/pac-tyler/PacTylerMap";
import PageWrapper from "@/components/PageWrapper";

const LINK_CLASS =
  "text-pac-ink underline decoration-pac-faint underline-offset-4 transition-colors hover:text-pac-gold hover:decoration-pac-gold";

/** How the pipeline works, one row each. Kept in sync with pi/services/pac-tyler-updater. */
const HOW_IT_WORKS = [
  {
    term: "Ride data",
    detail:
      "A Python script on my home server pulled every activity from Strava and split tracks wherever I paused and picked up somewhere else, so there are no false lines across town.",
  },
  {
    term: "Updates",
    detail: "New activities were added on each run without duplicating old ones.",
  },
  {
    term: "Street coverage",
    detail:
      "Streets come from OpenStreetMap, cut into 10 m pieces. A piece counts once a ride passes within 20 m of it heading along the street, so crossing at an intersection doesn't count.",
  },
];

/**
 * /pac-tyler: the bike-every-street-in-San-Diego project. An intro, the street coverage
 * scores, the ride map, the ride log, and the story and method behind it.
 *
 * all the data loads client side from the pi (see website/docs/PAC_TYLER_GUIDE.md), so
 * this page itself is static.
 *
 * @returns The page.
 */
export default function PacTyler() {
  return (
    <PageWrapper>
      <main className="min-h-screen bg-pac-bg font-pac text-pac-ink">
        <div className="mx-auto max-w-6xl px-5 pb-28 pt-24 sm:px-8 sm:pt-28">
          <header className="max-w-3xl">
            <p className="font-pac-mono text-xs text-pac-faint">San Diego, 2023 to 2026</p>
            <h1 className="mt-6">
              <Image
                src="/images/logo-Pac-Tyler.png"
                alt="Pac-Tyler"
                width={1024}
                height={251}
                className="h-auto w-full max-w-[520px]"
                priority
              />
            </h1>
            <p className="mt-8 text-balance text-2xl leading-snug tracking-tight text-pac-ink sm:text-[28px]">
              I&apos;m trying to ride every street in San Diego. It&apos;s like Pac-Man, but
              instead of ghosts trying to kill you, it&apos;s cars.
            </p>
            <p className="mt-5 flex items-baseline gap-2.5 text-sm text-pac-muted">
              <span aria-hidden className="h-2 w-2 shrink-0 translate-y-px rounded-full border border-pac-faint" />
              Rides stop at June 30, 2026, when Strava closed its API to free accounts.
            </p>
          </header>

          <div className="mt-16 sm:mt-20">
            <PacTylerCoverage />
          </div>

          <section aria-labelledby="pac-map-heading" className="mt-16 sm:mt-20">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-pac-line pb-3">
              <h2 id="pac-map-heading" className="text-sm font-medium">
                Every ride
              </h2>
              <span className="font-pac-mono text-xs text-pac-faint">
                Click the map to scroll-zoom. Click a ride for details.
              </span>
            </div>
            <div className="mt-4">
              <PacTylerMap />
            </div>
          </section>

          <div className="mt-16 sm:mt-20">
            <ActivityStatsPanel />
          </div>

          <div className="mt-20 grid gap-14 border-t border-pac-line pt-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-20">
            <section aria-labelledby="pac-why-heading">
              <h2 id="pac-why-heading" className="text-sm font-medium">
                Why
              </h2>
              <div className="mt-5 max-w-[62ch] space-y-4 text-[17px] leading-relaxed text-pac-muted">
                <p>
                  Inspired by{" "}
                  <a href="https://myhalfbakedideas.com/" target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                    Jeff
                  </a>
                  . One day, as I was moving back to San Diego and Jeff was looking to move away,
                  he described part of his motivation to leave.
                </p>
                <p className="border-l-2 border-pac-gold/60 pl-5 text-pac-ink">
                  He compared living in a city for a long time to being in a cottage in the woods
                  after a snowfall. At first the options are limitless, as you must blaze a trail
                  in every direction. But after some time you stamp down your main paths, and end
                  up sticking to them out of convenience.
                </p>
                <p>This is an attempt to continue exploring throughout my daily life.</p>
                <p>
                  Also inspired by Tom7&apos;s{" "}
                  <a href="https://www.youtube.com/watch?v=1c8i5SABqwU" target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                    Pac-Tom
                  </a>
                  .
                </p>
              </div>
            </section>

            <section aria-labelledby="pac-how-heading">
              <h2 id="pac-how-heading" className="text-sm font-medium">
                How it works
              </h2>
              <dl className="mt-5 divide-y divide-pac-line border-y border-pac-line">
                {HOW_IT_WORKS.map((item) => (
                  <div key={item.term} className="py-4">
                    <dt className="text-sm text-pac-ink">{item.term}</dt>
                    <dd className="mt-1 text-sm leading-relaxed text-pac-muted">{item.detail}</dd>
                  </div>
                ))}
              </dl>
              <a
                href="https://github.com/Tyler-Schwenk/Pac-Tyler"
                target="_blank"
                rel="noopener noreferrer"
                className={`mt-5 inline-block text-sm ${LINK_CLASS}`}
              >
                Code on GitHub
              </a>
            </section>
          </div>
        </div>
      </main>
    </PageWrapper>
  );
}
