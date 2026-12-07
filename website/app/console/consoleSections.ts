import { CONTROL_CONFIG, FLIES_SLOT_ID, FLY_SEASON, MALLARDS_SLOT_ID, MONITOR_SLOT_ID, PHOTOS_SLOT_ID } from "../display/displayConfig";
import { INITIAL_CONTROL_STATE, applyControlEvent, type ControlState, type DisplayMode } from "../display/kioskControl";

/**
 * The console panel's sections: an overview that runs the standard rotation,
 * and one per thing the screens can show. Picking a section puts the screens
 * on that thing, and whatever the screens are on picks the section, so keys
 * pressed on the keyboard keep the panel in step.
 */

export type SectionId = "overview" | "photos" | "mallards" | "flies" | "monitor" | "surf" | "bpm";

/** One section of the panel. */
export interface ConsoleSection {
  id: SectionId;
  /** Name on its tab. */
  label: string;
  /** What it is and how it works, a paragraph per entry. */
  description: string[];
  /**
   * The state the screens go to when the section's picked.
   * @param atMs - When it was picked, epoch ms.
   */
  enter: (atMs: number) => ControlState;
}

/**
 * The state a kiosk key press leads to from the standard display.
 * @param key - Kiosk key name.
 * @param atMs - When it was pressed, epoch ms.
 * @returns The state after it.
 */
function afterKey(key: string, atMs: number): ControlState {
  return applyControlEvent(INITIAL_CONTROL_STATE, { key, at_ms: atMs }, CONTROL_CONFIG);
}

/**
 * Staying on one rotation slot. There's no kiosk key that holds the photos
 * slot with its photos still changing (shortcut 1 freezes the photo), so the
 * holds are built directly; the kiosk gets here with ] and [.
 * @param slotId - The slot to stay on.
 * @returns The state.
 */
export function holdSlotState(slotId: string): ControlState {
  return { ...INITIAL_CONTROL_STATE, mode: { kind: "hold-slot", slotId } };
}

const LOREM_IPSUM = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
  "Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo.",
];

/** Every section, in tab order, whether or not it's in season. */
const ALL_SECTIONS: ConsoleSection[] = [
  {
    id: "overview",
    label: "overview",
    description: LOREM_IPSUM,
    enter: () => INITIAL_CONTROL_STATE,
  },
  {
    id: "photos",
    label: "photos",
    description: [
      "Random photos from every public gallery on this site, pulled live from the Pi's API. Each screen shuffles its own list and changes every 15 seconds, half a step out of time with the other, so the two screens take turns.",
      "Freezing stops both screens on the photo they're showing, and the arrows step through from there.",
    ],
    enter: () => holdSlotState(PHOTOS_SLOT_ID),
  },
  {
    id: "mallards",
    label: "mallards",
    description: [
      "The laptop screen shows the current mallard count, with one drifting duck per mallard behind it. The Pi checks the counter every 10 seconds and the screens hear about a new number straight away.",
      "Every new mallard takes over both screens, here and at home: the big speakers at home quack once per new mallard while the number ticks up with each quack, then the screens go back to what they were showing.",
      "The monitor keeps showing photos while it's up.",
    ],
    enter: (atMs) => afterKey("2", atMs),
  },
  {
    id: "flies",
    label: "flies",
    description: [
      "The house fly kill count. The monitor shows the scoreboard from the fly page, with everyone's kills, over the pile of every fly we've killed. New kills drop onto the pile as they're logged.",
      "The laptop screen shows just the total, a bit above center since the bottom of that screen is partly blocked.",
    ],
    enter: () => holdSlotState(FLIES_SLOT_ID),
  },
  {
    id: "monitor",
    label: "monitor",
    description: [
      "The machines that run the house and this site: fart-pi (the home server), displaytop (the laptop running these screens) and castpi (the kiln logger, only on during a firing). Each one reports its own stats to the Pi every 30 seconds, and these are the real numbers.",
      "The monitor shows each machine in full: cpu, memory and temperature up top with their last half hour, then the details (load, network and disk traffic, processes, swap, uptime) and every disk split into its partitions to scale. Hatched space isn't in use at all: a partition nobody mounted, or space that was never allocated. The laptop screen shows just the cpu, memory and temperature, big.",
    ],
    enter: () => holdSlotState(MONITOR_SLOT_ID),
  },
  {
    id: "surf",
    label: "surf cams",
    description: [
      "Live surf cams from around San Diego. On the real console the monitor plays the cam's stream full screen with an info bar over it, and the laptop shows the conditions: waves, wind and the tide curve.",
      "The cams' owners don't let other sites embed their streams, so here the video is a drawn stand-in and the conditions are made up, though shaped like the real thing. The link below opens the real stream of the cam that's up.",
    ],
    enter: (atMs) => afterKey("3", atMs),
  },
  {
    id: "bpm",
    label: "bpm",
    description: [
      "A mic in the room listens to whatever's playing. A little agent on the laptop tracks the tempo and the spectrum, and the screens turn that into visualizers that pulse on the beat.",
      "There's no mic here, so your browser plays a synthesised 122 bpm house loop and analyses it the same way. If the pulse looks off from what you hear, nudge the beat earlier or later.",
    ],
    enter: (atMs) => afterKey("b", atMs),
  },
];

/** The sections, in tab order. The flies tab only shows in fly season, like its slot. */
export const CONSOLE_SECTIONS: ConsoleSection[] = ALL_SECTIONS.filter((section) => FLY_SEASON || section.id !== "flies");

/**
 * The section for what the screens are doing.
 * @param mode - Current display mode.
 * @returns The section that covers it.
 */
export function sectionForMode(mode: DisplayMode): SectionId {
  if (mode.kind === "rotation") return "overview";
  if (mode.kind === "hold-photo") return "photos";
  if (mode.kind === "cam-rotation") return "surf";
  if (mode.kind === "bpm") return "bpm";
  if (mode.slotId === PHOTOS_SLOT_ID) return "photos";
  if (mode.slotId === MALLARDS_SLOT_ID) return "mallards";
  if (mode.slotId === FLIES_SLOT_ID) return "flies";
  if (mode.slotId === MONITOR_SLOT_ID) return "monitor";
  return "surf";
}
