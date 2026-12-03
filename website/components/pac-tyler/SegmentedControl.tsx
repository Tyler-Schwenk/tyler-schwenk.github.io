"use client";

/** One choice in a segmented control. */
export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * A row of joined toggle buttons where exactly one is on, for switching views.
 *
 * @param props.label - What the choice is, for screen readers.
 * @param props.options - The choices, in display order.
 * @param props.value - The choice that's on.
 * @param props.onChange - Called with a choice's value when it's picked.
 * @returns The control.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-lg border border-pac-line bg-pac-raised p-0.5"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`rounded-md px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-pac-gold ${
              active ? "bg-pac-line text-pac-ink" : "text-pac-muted hover:text-pac-ink"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
