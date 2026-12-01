import Link from "next/link";
import type { ReactNode } from "react";
import { BOOTH_GUIDE_PATH } from "@/app/opium-den/djApi";

/** who a stage is waiting on. */
type StageOwner = "you" | "Tyler";

/** one stage of becoming a dj. */
interface OnboardingStage {
  title: string;
  owner: StageOwner;
  detail: string;
  /** where to read how, if there's somewhere. */
  href?: string;
}

/**
 * the way from asking to playing a first set, in order. the guide's steps carry matching
 * ids (#step-n), so each stage links straight to its part of the guide.
 */
export const ONBOARDING_STAGES: OnboardingStage[] = [
  {
    title: "Ask to join",
    owner: "you",
    detail: "Pick a DJ name and a handle, and tell Tyler who you are.",
  },
  {
    title: "Tyler lets you in",
    owner: "Tyler",
    detail: "You get an email with your booth login and a Tailscale invite to the den's server.",
  },
  {
    title: "Join the network",
    owner: "you",
    detail: "Install Tailscale and accept the invite, so your laptop can reach the den.",
    href: `${BOOTH_GUIDE_PATH}#step-1`,
  },
  {
    title: "Set up butt",
    owner: "you",
    detail: "Get your master into butt and paste in the settings from your booth.",
    href: `${BOOTH_GUIDE_PATH}#step-2`,
  },
  {
    title: "Play",
    owner: "you",
    detail: "butt goes live when there's sound. The set lands on your page.",
    href: `${BOOTH_GUIDE_PATH}#step-4`,
  },
];

/** how far along a stage is, or "overview" when nobody's progress is being shown. */
type StageState = "done" | "current" | "todo" | "overview";

const CIRCLE_CLASS: Record<StageState, string> = {
  done: "border-den-ink bg-den-ink text-den-bg",
  current: "border-den-accent bg-den-accent text-den-bg shadow-[0_0_0_4px_rgba(229,72,77,0.18)]",
  todo: "border-den-line bg-den-bg text-den-faint",
  overview: "border-den-ink bg-den-bg text-den-ink",
};
const TITLE_CLASS: Record<StageState, string> = {
  done: "text-den-ink",
  current: "text-den-ink",
  todo: "text-den-faint",
  overview: "text-den-ink",
};

/**
 * a small check mark for a finished stage.
 *
 * @returns {JSX.Element} the svg.
 */
function CheckMark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5">
      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * the little tag beside a stage's title: whose turn it is, or that it's done.
 *
 * @param {object} props
 * @param {StageState} props.state - how far along it is.
 * @param {StageOwner} props.owner - who it's waiting on.
 * @returns {JSX.Element} the tag.
 */
function StageTag({ state, owner }: { state: StageState; owner: StageOwner }) {
  if (state === "current") {
    const text = owner === "Tyler" ? "waiting on Tyler" : "you're here";
    return <span className="font-den-mono text-[10px] uppercase text-den-accent-soft">{text}</span>;
  }
  if (state === "done") return <span className="font-den-mono text-[10px] uppercase text-den-muted">done</span>;
  return <span className="font-den-mono text-[10px] uppercase text-den-faint">{owner}</span>;
}

/**
 * works out a stage's state from where the guest's at.
 *
 * @param {number} index - the stage.
 * @param {number | undefined} current - the stage they're on, or undefined for an overview.
 * @returns {StageState} the state.
 */
function stageState(index: number, current: number | undefined): StageState {
  if (current === undefined) return "overview";
  if (index < current) return "done";
  return index === current ? "current" : "todo";
}

// the track's layout classes: always down a column, or across from sm up
const LAYOUT_CLASS = {
  vertical: { list: "flex flex-col", stop: "", line: "" },
  responsive: {
    list: "flex flex-col sm:flex-row",
    stop: "sm:flex-1 sm:flex-col sm:pb-0 sm:pr-4",
    line: "sm:bottom-auto sm:left-8 sm:right-0 sm:top-[15px] sm:h-px sm:w-auto",
  },
};

/**
 * the dj onboarding track: every stage from asking to join to a first set, as numbered
 * stops on a line (across on wider screens, down on phones, or always down when it's a
 * sidebar), marked done, where they are, or still to come, each saying whose turn it is
 * and linking to the guide. leave out `current` for a plain overview of the whole way in.
 *
 * @param {object} props
 * @param {number} [props.current] - index into ONBOARDING_STAGES of the stage they're on.
 * @param {ReactNode} [props.note] - a line under the track about where they stand.
 * @param {boolean} [props.vertical] - always one column, for beside a form.
 * @param {string} [props.className] - extra classes on the panel (spacing).
 * @returns {JSX.Element} the track.
 */
export default function GuestOnboardingTrack({
  current,
  note,
  vertical = false,
  className = "mt-8",
}: {
  current?: number;
  note?: ReactNode;
  vertical?: boolean;
  className?: string;
}) {
  const layout = LAYOUT_CLASS[vertical ? "vertical" : "responsive"];
  return (
    <section aria-label="Becoming a DJ" className={`border border-den-ink bg-den-raised p-5 ${className}`}>
      <ol className={layout.list}>
        {ONBOARDING_STAGES.map((stage, index) => {
          const state = stageState(index, current);
          const last = index === ONBOARDING_STAGES.length - 1;
          return (
            <li
              key={stage.title}
              aria-current={state === "current" ? "step" : undefined}
              className={`relative flex gap-3 pb-6 last:pb-0 ${layout.stop}`}
            >
              {!last && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 left-[15px] top-8 w-px ${layout.line} ${
                    state === "done" ? "bg-den-ink" : "bg-den-line"
                  }`}
                />
              )}
              <span
                className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 font-den-mono text-xs font-bold ${CIRCLE_CLASS[state]}`}
              >
                {state === "done" ? <CheckMark /> : index + 1}
              </span>
              <div className="min-w-0">
                <StageTag state={state} owner={stage.owner} />
                <p className={`text-sm font-semibold leading-snug ${TITLE_CLASS[state]}`}>{stage.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-den-muted">{stage.detail}</p>
                {stage.href && state !== "done" && (
                  <Link
                    href={stage.href}
                    className="mt-1 inline-block font-den-mono text-[10px] uppercase text-den-ink transition-colors hover:text-den-accent-soft"
                  >
                    How &rarr;
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {note && <p className="mt-5 border-t border-den-line pt-4 text-sm text-den-muted">{note}</p>}
    </section>
  );
}
