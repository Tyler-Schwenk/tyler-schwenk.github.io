"use client";

import type { SegmentOption } from "./SegmentedControl";

interface RangeStepperProps {
  label: string;
  options: SegmentOption<string>[];
  value: string;
  onChange: (value: string) => void;
}

const STEP_BUTTON_CLASS =
  "flex h-8 w-8 items-center justify-center text-pac-muted transition-colors hover:text-pac-ink disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-pac-gold";

/**
 * Pick one of an ordered list, by dropdown or by stepping to the previous or next one.
 *
 * @param props.label - What's being picked, for screen readers.
 * @param props.options - The choices, oldest first.
 * @param props.value - The picked choice's value.
 * @param props.onChange - Called with the newly picked value.
 * @returns The stepper.
 */
export function RangeStepper({ label, options, value, onChange }: RangeStepperProps) {
  const index = options.findIndex((option) => option.value === value);
  const step = (offset: number): void => {
    const next = options[index + offset];
    if (next) onChange(next.value);
  };

  return (
    <div className="inline-flex items-center rounded-lg border border-pac-line bg-pac-raised">
      <button
        type="button"
        aria-label={`Previous ${label.toLowerCase()}`}
        className={`${STEP_BUTTON_CLASS} rounded-l-lg`}
        disabled={index <= 0}
        onClick={() => step(-1)}
      >
        <Chevron direction="left" />
      </button>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="cursor-pointer appearance-none bg-transparent px-1 py-1.5 text-center text-sm tabular-nums text-pac-ink [color-scheme:dark] focus-visible:outline-2 focus-visible:outline-pac-gold"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label={`Next ${label.toLowerCase()}`}
        className={`${STEP_BUTTON_CLASS} rounded-r-lg`}
        disabled={index < 0 || index >= options.length - 1}
        onClick={() => step(1)}
      >
        <Chevron direction="right" />
      </button>
    </div>
  );
}

/**
 * A small chevron icon.
 *
 * @param props.direction - Which way it points.
 * @returns The icon.
 */
function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path
        d={direction === "left" ? "M8.5 3 4.5 7l4 4" : "M5.5 3l4 4-4 4"}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
