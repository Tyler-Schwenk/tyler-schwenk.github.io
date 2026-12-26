"use client";

import { useRef, type PointerEvent, type PointerEventHandler, type TouchEvent } from "react";

// how far a finger moves before it's a drag or a scroll, not a tap
const TAP_SLOP_PX = 10;
// after a touch, phones send the page a pretend mouse click too. sliders ignore changes this soon after one
const AFTER_TOUCH_MS = 1000;

/** a finger on a slider: where it landed, and what it's turned out to be doing. */
type Touch = { x: number; y: number; doing: "tap" | "drag" | "scroll" };

/**
 * a slider's touch handling: a tap jumps there, a sideways drag scrubs, and scrolling the
 * page with a finger that landed on it does nothing. the browser's own range input jumps
 * the moment it's touched, so while there's a finger down its changes are ignored.
 */
function useSliderTouch(max: number, step: number, onChange: (value: number) => void, onRelease?: () => void) {
  const touch = useRef<Touch | null>(null);
  const lastTouchMs = useRef(-Infinity);

  const moveTo = (event: TouchEvent<HTMLInputElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (event.changedTouches[0].clientX - box.left) / box.width));
    onChange(Math.round((fraction * max) / step) * step);
  };

  return {
    ignoresChanges: () => touch.current !== null || performance.now() - lastTouchMs.current < AFTER_TOUCH_MS,
    handlers: {
      onTouchStart: (event: TouchEvent<HTMLInputElement>) => {
        const { clientX, clientY } = event.touches[0];
        // a second finger is a pinch
        touch.current = { x: clientX, y: clientY, doing: event.touches.length > 1 ? "scroll" : "tap" };
      },
      onTouchMove: (event: TouchEvent<HTMLInputElement>) => {
        const current = touch.current;
        if (!current) return;
        const acrossPx = Math.abs(event.touches[0].clientX - current.x);
        const downPx = Math.abs(event.touches[0].clientY - current.y);
        if (current.doing === "tap" && Math.max(acrossPx, downPx) > TAP_SLOP_PX) {
          current.doing = acrossPx > downPx ? "drag" : "scroll";
        }
        if (current.doing === "drag") moveTo(event);
      },
      onTouchEnd: (event: TouchEvent<HTMLInputElement>) => {
        const doing = touch.current?.doing;
        touch.current = null;
        lastTouchMs.current = performance.now();
        if (max <= 0 || doing === undefined || doing === "scroll") return;
        moveTo(event);
        onRelease?.();
      },
      // the browser took over to scroll. a drag that got going still lands where it was
      onTouchCancel: () => {
        const dragged = touch.current?.doing === "drag";
        touch.current = null;
        lastTouchMs.current = performance.now();
        if (dragged) onRelease?.();
      },
    },
  };
}

/**
 * an invisible range input stretched over whatever draws a slider (a track, a waveform),
 * so clicking, dragging, keyboards and screen readers all get the native control while
 * the drawing underneath stays custom. fingers go through useSliderTouch. the parent
 * needs `relative`.
 *
 * @param {object} props
 * @param {number} props.value - current value.
 * @param {number} props.max - the end of the range; 0 disables it.
 * @param {(value: number) => void} props.onChange - called while dragging.
 * @param {() => void} [props.onRelease] - called when the finger, mouse or key lets go.
 * @param {string} props.label - accessible name, like "seek" or "volume".
 * @param {string} [props.valueText] - spoken value, like "3:12 of 58:40".
 * @param {number} [props.step] - input step.
 * @param {PointerEventHandler<HTMLInputElement>} [props.onPointerMove] - for hover previews.
 * @param {PointerEventHandler<HTMLInputElement>} [props.onPointerLeave] - for hover previews.
 * @returns {JSX.Element} the input.
 */
export function RangeOverlay({
  value,
  max,
  onChange,
  onRelease,
  label,
  valueText,
  step = 1,
  onPointerMove,
  onPointerLeave,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
  onRelease?: () => void;
  label: string;
  valueText?: string;
  step?: number;
  onPointerMove?: PointerEventHandler<HTMLInputElement>;
  onPointerLeave?: PointerEventHandler<HTMLInputElement>;
}) {
  const touch = useSliderTouch(max, step, onChange, onRelease);
  const releaseMouse = (event: PointerEvent) => {
    if (event.pointerType !== "touch") onRelease?.();
  };

  return (
    <input
      type="range"
      min={0}
      max={max || 1}
      step={step}
      value={max > 0 ? value : 0}
      disabled={max <= 0}
      onChange={(event) => {
        if (!touch.ignoresChanges()) onChange(Number(event.target.value));
      }}
      {...touch.handlers}
      // letting go twice is harmless
      onPointerUp={releaseMouse}
      onPointerCancel={releaseMouse}
      onKeyUp={onRelease}
      onBlur={onRelease}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      aria-label={label}
      aria-valuetext={valueText}
      className="absolute inset-0 h-full w-full cursor-pointer touch-pan-y touch-pinch-zoom opacity-0 disabled:cursor-default"
    />
  );
}

/**
 * a slim slider for the player's progress and volume: a filled track you can click or
 * drag, with a knob that shows on hover. it's a real range input underneath
 * (RangeOverlay), so keyboards and screen readers get the native control.
 *
 * @param {object} props
 * @param {number} props.value - current value.
 * @param {number} props.max - the end of the range; 0 disables it.
 * @param {(value: number) => void} props.onChange - called while dragging.
 * @param {() => void} [props.onRelease] - called when the finger, mouse or key lets go.
 * @param {string} props.label - accessible name, like "seek" or "volume".
 * @param {string} [props.valueText] - spoken value, like "3:12 of 58:40".
 * @param {number} [props.step] - input step.
 * @param {boolean} [props.needle] - in the live section, its knob is the tuner's needle, always showing.
 * @param {string} [props.className] - layout classes for the wrapper.
 * @returns {JSX.Element} the slider.
 */
export default function SliderBar({
  value,
  max,
  onChange,
  onRelease,
  label,
  valueText,
  step = 1,
  needle = false,
  className = "",
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
  onRelease?: () => void;
  label: string;
  valueText?: string;
  step?: number;
  needle?: boolean;
  className?: string;
}) {
  const fillPct = max > 0 ? Math.min(100, (value / max) * 100) : 0;

  return (
    <div className={`group relative flex h-4 items-center ${className}`}>
      <div className="relative h-1 w-full rounded-full bg-den-ink/15 transition-[height] group-hover:h-1.5">
        <div className="absolute inset-y-0 left-0 rounded-full bg-den-accent" style={{ width: `${fillPct}%` }} />
        <div
          className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-den-ink opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 ${
            needle ? "den-needle" : ""
          }`}
          style={{ left: `${fillPct}%` }}
        />
      </div>
      <RangeOverlay
        value={value}
        max={max}
        step={step}
        onChange={onChange}
        onRelease={onRelease}
        label={label}
        valueText={valueText}
      />
    </div>
  );
}
