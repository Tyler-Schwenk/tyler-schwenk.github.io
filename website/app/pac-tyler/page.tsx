import Image from "next/image";
import ActivityStatsPanel from "@/components/pac-tyler/ActivityStatsPanel";
import PacTylerCoverage from "@/components/pac-tyler/PacTylerCoverage";
import PacTylerMap from "@/components/pac-tyler/PacTylerMap";
import PageWrapper from "@/components/PageWrapper";

const LINK_CLASS =
  "text-pac-ink underline decoration-pac-faint underline-offset-4 transition-colors hover:text-pac-gold hover:decoration-pac-gold";

/** How the pipeline works, in the order a ride goes through it. Kept in sync with pi/services/pac-tyler-updater. */
const HOW_IT_WORKS = [
  {
    term: "Recording",
    detail:
      "I record each ride on my phone with GPSLogger, an open source GPS app. When I stop, it sends the track to my home server over SFTP via tailscale. A note I add during the ride becomes its title.",
  },
  {
    term: "Adding rides",
    detail:
      "Every hour a Python script on the server picks up new rides and adds them to the map. It splits a track wherever it jumps more than 2 km between points, so a GPS glitch doesn't draw a line across town.",
  },
  {
    term: "Street coverage",
    detail:
      "Streets come from OpenStreetMap, minus freeways, alleys and private roads, inside three areas I drew by hand. Each street is cut into 10 m pieces, and a piece counts once a ride passes within 20 m of it heading along the street, so crossing at an intersection doesn't count. It's recounted after every new ride.",
  },
  {
    term: "Before December 2026",
    detail: "Rides came from Strava, until Strava put its API behind a paywall.",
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
            <h1>
              <Image
                src="/images/logo-Pac-Tyler.png"
                alt="Pac-Tyler"
                width={1024}
                height={251}
                className="h-auto w-full max-w-[760px]"
                priority
              />
            </h1>
            <p className="mt-8 text-balance text-2xl leading-snug tracking-tight text-pac-ink sm:text-[28px]">
              I&apos;m trying to ride every street in San Diego. It&apos;s like Pac-Man, but
              instead of ghosts trying to kill you, it&apos;s cars.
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

          <section aria-labelledby="pac-why-heading" className="mt-16 sm:mt-20">
            <h2 id="pac-why-heading" className="border-b border-pac-line pb-3 text-sm font-medium">
              Why
            </h2>
            {/* two columns on wide screens: uses the width while keeping lines a readable length */}
            <div className="mt-6 gap-12 text-[17px] leading-relaxed text-pac-muted lg:columns-2 [&>p+p]:mt-4">
              <p>
                Inspired by{" "}
                <a href="https://myhalfbakedideas.com/" target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                  Jeff
                </a>
                . One day, as I was moving back to San Diego and Jeff was looking to move away,
                he described part of his motivation to leave. He compared living in a city for
                a long time to being in a cottage in the woods after a snowfall. At first the
                options are limitless, as you must blaze a trail in every direction. But after
                some time you stamp down your main paths, and end up sticking to them out of
                convenience. This is an attempt to continue exploring throughout my daily life.
              </p>
              <p>
                Also inspired by Tom7&apos;s{" "}
                <a href="https://www.youtube.com/watch?v=1c8i5SABqwU" target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                  Pac-Tom
                </a>
                .
              </p>
            </div>
          </section>

          <section aria-labelledby="pac-how-heading" className="mt-16 sm:mt-20">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-pac-line pb-3">
              <h2 id="pac-how-heading" className="text-sm font-medium">
                How it works
              </h2>
              <a
                href="https://github.com/Tyler-Schwenk/tyler-schwenk.github.io/tree/main/pi/services/pac-tyler-updater"
                target="_blank"
                rel="noopener noreferrer"
                className={`text-sm ${LINK_CLASS}`}
              >
                Code on GitHub
              </a>
            </div>
            <dl className="mt-6 grid gap-x-12 gap-y-8 sm:grid-cols-2">
              {HOW_IT_WORKS.map((item) => (
                <div key={item.term}>
                  <dt className="text-sm text-pac-ink">{item.term}</dt>
                  <dd className="mt-1.5 text-[15px] leading-relaxed text-pac-muted">{item.detail}</dd>
                </div>
              ))}
            </dl>
          </section>

        </div>
      </main>
    </PageWrapper>
  );
}
