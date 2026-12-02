"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { adminRequest, errorMessage, jsonBody, useAdminFetch } from "@/app/admin/adminApi";
import { Button, FlashMessage, useFlash } from "@/app/admin/ui";
import { BOOTH_GUIDE_PATH, DJ_GUEST_ME_PATH, type DjGuestMe, type DjSetupHandStep } from "@/app/opium-den/djApi";
import { DEN_LINK_CLASS } from "./DenForm";
import { djSetupItems, nextDjSetupItem, type DjSetupItem, type DjSetupItemId } from "./djSetup";
import { ButtCommonSettings, InstallTailscale, SoundIntoButt } from "./DjSetupSteps";
import GuestButtSettings from "./GuestButtSettings";

const SETUP_PATH = `${DJ_GUEST_ME_PATH}/setup`;

/**
 * a small check mark for a finished step.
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
 * the little tag on a step's right: done, what it's waiting on, or that it's optional.
 *
 * @param {DjSetupItem} item - the step.
 * @returns {string | null} the tag, or null when it's just to do.
 */
function itemTag(item: DjSetupItem): string | null {
  if (item.done) return "done";
  if (item.lockedUntil !== null) return item.lockedUntil;
  return item.optional ? "optional" : null;
}

/**
 * one step: a circle that's checked once it's done, its title, and the instructions under
 * it when it's open. a locked one doesn't open and says what it's waiting on.
 *
 * @param {object} props
 * @param {DjSetupItem} props.item - the step.
 * @param {boolean} props.open - whether its instructions are showing.
 * @param {() => void} props.onToggle - opens or closes it.
 * @param {ReactNode} props.children - the instructions.
 * @returns {JSX.Element} the step.
 */
function SetupRow({ item, open, onToggle, children }: { item: DjSetupItem; open: boolean; onToggle: () => void; children: ReactNode }) {
  const locked = item.lockedUntil !== null && !item.done;
  const panelId = `setup-${item.id}`;
  const tag = itemTag(item);
  return (
    <li className="border-b border-den-line last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        disabled={locked}
        aria-expanded={open && !locked}
        aria-controls={panelId}
        className="flex w-full items-center gap-3 py-3 text-left"
      >
        <span
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 ${
            item.done ? "border-den-ink bg-den-ink text-den-bg" : "border-den-line"
          }`}
        >
          {item.done && <CheckMark />}
        </span>
        <span className={`min-w-0 flex-1 font-semibold ${locked ? "text-den-faint" : "text-den-ink"}`}>{item.title}</span>
        {tag && <span className="font-den-mono text-[10px] uppercase text-den-muted">{tag}</span>}
      </button>
      <div
        id={panelId}
        hidden={!open || locked}
        className="pb-5 pl-10 text-sm leading-relaxed text-den-muted [&_b]:font-semibold [&_b]:text-den-ink"
      >
        {children}
      </div>
    </li>
  );
}

/**
 * accepting the tailscale invite, or that it's coming.
 *
 * @param {object} props
 * @param {string | null} props.url - the invite, null while tyler hasn't set it.
 * @returns {JSX.Element} the paragraph.
 */
function AcceptInvite({ url }: { url: string | null }) {
  if (url === null) {
    return <p>The invite to the den&apos;s server isn&apos;t set up yet; Tyler&apos;s on it, and it shows up here once it is.</p>;
  }
  return (
    <p>
      <a href={url} target="_blank" rel="noopener noreferrer" className={DEN_LINK_CLASS}>
        Accept the invite to the den&apos;s server
      </a>
      . It adds <b>fart-pi</b> to your Tailscale, and gives it access to nothing of yours.
    </p>
  );
}

/**
 * a step's instructions.
 *
 * @param {object} props
 * @param {DjSetupItemId} props.id - the step.
 * @param {DjGuestMe} props.me - the dj.
 * @param {(me: DjGuestMe) => void} props.onChange - called with the profile after a new stream password.
 * @param {() => void} props.onShowPage - goes to the "your page" tab.
 * @returns {JSX.Element} the instructions.
 */
function StepBody({
  id,
  me,
  onChange,
  onShowPage,
}: {
  id: DjSetupItemId;
  me: DjGuestMe;
  onChange: (me: DjGuestMe) => void;
  onShowPage: () => void;
}) {
  switch (id) {
    case "page":
      return (
        <>
          <p>A photo, a bit about you, and your links. It&apos;s what people see when they click your name.</p>
          <Button size="sm" className="self-start" onClick={onShowPage}>
            Go to your page
          </Button>
        </>
      );
    case "tailscale":
      return <InstallTailscale />;
    case "sound":
      return <SoundIntoButt />;
    case "invite":
      return <AcceptInvite url={me.tailscale_invite_url} />;
    case "settings":
      return (
        <>
          <p>In butt&apos;s Settings, add a server (Main, Server, Add) with these:</p>
          <GuestButtSettings me={me} onChange={onChange} />
          <ButtCommonSettings />
          <p>
            To test it, with Tailscale on, press butt&apos;s play button. This ticks itself once butt connects. That&apos;s
            live, but anything under two minutes isn&apos;t kept.
          </p>
        </>
      );
    case "play":
      return (
        <p>
          Play something. butt goes live by itself after about five seconds of sound, and the booth says you&apos;re on
          air. Stop for a minute and it ends; if it ran over two minutes, the set&apos;s on your page.
        </p>
      );
  }
}

/**
 * the booth's setup checklist: everything between making an account and a first set, in
 * any order that works. steps the booth can see for itself tick themselves (djSetup.ts);
 * the rest are ticked here and kept on their account. what needs tyler's approval or a
 * working connection stays locked until then. it's also where a dj finds their butt
 * settings later on. see website/docs/OPIUM_DEN.md#djs.
 *
 * @param {object} props
 * @param {DjGuestMe} props.me - the dj.
 * @param {boolean} props.played - whether they've a set of their own or are on air.
 * @param {(me: DjGuestMe) => void} props.onChange - called with the profile after a change.
 * @param {() => void} props.onShowPage - goes to the "your page" tab.
 * @returns {JSX.Element} the checklist.
 */
export default function GuestSetup({
  me,
  played,
  onChange,
  onShowPage,
}: {
  me: DjGuestMe;
  played: boolean;
  onChange: (me: DjGuestMe) => void;
  onShowPage: () => void;
}) {
  const adminFetch = useAdminFetch();
  const items = djSetupItems(me, played);
  const [openId, setOpenId] = useState<DjSetupItemId | null>(() => nextDjSetupItem(items));
  const [busy, setBusy] = useState(false);
  const [flash, showFlash] = useFlash();
  const doneCount = items.filter((item) => item.done).length;

  const tick = async (step: DjSetupHandStep, done: boolean) => {
    setBusy(true);
    try {
      const updated = await adminRequest<DjGuestMe>(adminFetch, SETUP_PATH, "couldn't save that", jsonBody("PUT", { step, done }));
      if (updated) {
        onChange(updated);
        if (done) setOpenId(nextDjSetupItem(djSetupItems(updated, played)));
      }
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <section aria-label="Setup" className="border border-den-ink bg-den-raised p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-den-line pb-3">
        <h2 className="font-semibold text-den-ink">
          Setup <span className="ml-2 font-den-mono text-[11px] uppercase text-den-muted">{doneCount} of {items.length} done</span>
        </h2>
        <Link href={BOOTH_GUIDE_PATH} className="font-den-mono text-[11px] uppercase text-den-muted underline hover:text-den-accent-soft">
          Guide and fixes
        </Link>
      </div>
      <ul>
        {items.map((item) => {
          const { handStep } = item;
          // a tick the booth worked out (butt connected, they've played) can't be taken back
          const canTick = handStep !== null && (!item.done || me.setup_done.includes(handStep));
          return (
            <SetupRow
              key={item.id}
              item={item}
              open={openId === item.id}
              onToggle={() => setOpenId(openId === item.id ? null : item.id)}
            >
              <div className="flex flex-col gap-3">
                <StepBody id={item.id} me={me} onChange={onChange} onShowPage={onShowPage} />
                {canTick && (
                  <Button
                    size="sm"
                    variant={item.done ? "quiet" : "primary"}
                    className="self-start"
                    disabled={busy}
                    onClick={() => tick(handStep, !item.done)}
                  >
                    {item.done ? "Not done yet" : "Mark as done"}
                  </Button>
                )}
              </div>
            </SetupRow>
          );
        })}
      </ul>
      <FlashMessage flash={flash} />
    </section>
  );
}
