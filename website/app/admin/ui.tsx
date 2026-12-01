"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type DragEvent,
  type ReactNode,
} from "react";
import { DEN_INPUT_CLASS } from "@/components/opium-den/DenForm";

/**
 * The admin page's building blocks: buttons, form fields, cards, messages,
 * a file drop zone. Sized for thumbs first (44px touch targets, 16px inputs so
 * iOS doesn't zoom in on focus), and they just get roomier on a laptop.
 *
 * They come in two looks: the admin page's dark one, and the opium den's paper and ink
 * (the dj booth and dj admin, which live in the den). Wrap a tree in
 * <UiLookProvider value="den"> to get the den's; the default is the admin's.
 */

// how long a success/error message stays up
const FLASH_DURATION_MS = 4_000;

type ButtonVariant = "primary" | "ghost" | "danger" | "quiet";
type ButtonSize = "md" | "sm";
type BadgeTone = "green" | "grey" | "orange";

/** Which look the building blocks are drawn in. */
export type UiLook = "admin" | "den";

/** Every class the building blocks change between looks. */
interface LookClasses {
  button: string;
  buttonVariants: Record<ButtonVariant, string>;
  input: string;
  label: string;
  card: string;
  summary: string;
  muted: string;
  badge: string;
  badgeTones: Record<BadgeTone, string>;
  flash: string;
  flashTones: { success: string; error: string };
  dropZone: string;
  dropZoneIdle: string;
  dropZoneDragging: string;
  dropZoneHint: string;
  /** A heading on a card (the login form's). */
  heading: string;
  /** Small secondary text. */
  subtle: string;
}

const LOOKS: Record<UiLook, LookClasses> = {
  admin: {
    button: "rounded-lg",
    buttonVariants: {
      primary: "bg-orange-500 text-white hover:bg-orange-400",
      ghost: "bg-slate-800 text-slate-100 hover:bg-slate-700",
      danger: "bg-red-950 text-red-300 hover:bg-red-900",
      quiet: "bg-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-100",
    },
    input:
      "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-base text-slate-100 placeholder:text-slate-500 focus:border-orange-500 focus:outline-none",
    label: "text-xs font-medium uppercase tracking-wider text-slate-400",
    card: "rounded-xl border border-slate-800 bg-slate-900",
    summary: "text-sm text-slate-400",
    muted: "text-slate-500",
    badge: "rounded-full font-bold tracking-wider",
    badgeTones: {
      green: "bg-green-950 text-green-300",
      grey: "bg-slate-800 text-slate-300",
      orange: "bg-orange-950 text-orange-300",
    },
    flash: "rounded-lg",
    flashTones: { success: "bg-green-950 text-green-300", error: "bg-red-950 text-red-300" },
    dropZone: "rounded-xl",
    dropZoneIdle: "border-slate-700 text-slate-400 hover:border-slate-500",
    dropZoneDragging: "border-orange-500 bg-orange-500/10 text-slate-100",
    dropZoneHint: "text-slate-500",
    heading: "text-white",
    subtle: "text-slate-400",
  },
  den: {
    button: "rounded-full",
    buttonVariants: {
      primary: "bg-den-ink text-den-bg hover:bg-den-accent",
      ghost: "border border-den-ink text-den-ink hover:bg-den-ink hover:text-den-bg",
      danger: "border border-den-accent text-den-accent-soft hover:bg-den-accent hover:text-den-bg",
      quiet: "font-den-mono uppercase text-den-muted hover:text-den-accent-soft",
    },
    input: DEN_INPUT_CLASS,
    label: "font-den-mono text-[11px] uppercase text-den-muted",
    card: "border border-den-ink bg-den-raised",
    summary: "font-den-mono text-[11px] uppercase text-den-muted",
    muted: "text-den-muted",
    badge: "border font-den-mono",
    badgeTones: {
      green: "border-den-ink bg-den-ink text-den-bg",
      grey: "border-den-line text-den-muted",
      orange: "border-den-accent bg-den-accent text-den-bg",
    },
    flash: "border",
    flashTones: {
      success: "border-den-ink bg-den-bg text-den-ink",
      error: "border-den-accent bg-den-bg text-den-accent-soft",
    },
    dropZone: "",
    dropZoneIdle: "border-den-ink text-den-muted hover:border-den-accent hover:text-den-ink",
    dropZoneDragging: "border-den-accent bg-den-accent/10 text-den-ink",
    dropZoneHint: "font-den-mono text-den-faint",
    heading: "text-den-ink",
    subtle: "text-den-muted",
  },
};

const UiLookContext = createContext<UiLook>("admin");

/** Draws every building block under it in the given look ("den" for the opium den's pages). */
export const UiLookProvider = UiLookContext.Provider;

/**
 * The classes for the look the building blocks are in here.
 * @returns The current look's classes, the admin's outside any UiLookProvider.
 */
export function useLookClasses(): LookClasses {
  return LOOKS[useContext(UiLookContext)];
}

const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "min-h-11 px-4 text-sm",
  sm: "min-h-9 px-3 text-xs",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/**
 * A button. Defaults to type="button" so it never submits a form by accident.
 * @param props.variant - Look: primary (orange, or ink in the den), ghost (default), danger, quiet.
 * @param props.size - md (44px tall) or sm.
 */
export function Button({ variant = "ghost", size = "md", className = "", type = "button", ...props }: ButtonProps) {
  const look = useLookClasses();
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 ${look.button} ${look.buttonVariants[variant]} ${BUTTON_SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  );
}

/** Classes for text inputs, textareas and selects, in the admin page's look. Use useInputClass where the den's look can apply. */
export const INPUT_CLASS = LOOKS.admin.input;

/**
 * Classes for text inputs, textareas and selects, in the current look.
 * @returns The classes.
 */
export function useInputClass(): string {
  return useLookClasses().input;
}

/**
 * A labelled form field.
 * @param props.label - Field name.
 * @param props.htmlFor - Id of the input it labels.
 * @param props.children - The input.
 */
export function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  const look = useLookClasses();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className={look.label}>
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * A raised panel.
 * @param props.children - Contents.
 * @param props.className - Extra classes (padding is up to the caller).
 */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`${useLookClasses().card} ${className}`}>{children}</div>;
}

/**
 * A row above a list: what's in it on the left, actions on the right.
 * @param props.summary - Like "12 galleries".
 * @param props.children - Action buttons.
 */
export function Toolbar({ summary, children }: { summary: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <span className={useLookClasses().summary}>{summary}</span>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

/**
 * Grey placeholder text for loading and empty states.
 * @param props.children - The text.
 */
export function Muted({ children }: { children: ReactNode }) {
  return <p className={`py-6 text-center text-sm ${useLookClasses().muted}`}>{children}</p>;
}

/**
 * A small pill label.
 * @param props.tone - green (good), grey (neutral) or orange (attention).
 * @param props.children - The text.
 */
export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  const look = useLookClasses();
  return (
    <span className={`px-2 py-0.5 text-[10px] uppercase ${look.badge} ${look.badgeTones[tone]}`}>
      {children}
    </span>
  );
}

/** A message shown for a few seconds after an action. */
export type Flash = { kind: "success" | "error"; text: string } | null;

/**
 * A success/error message that clears itself after FLASH_DURATION_MS.
 * @returns The current message and a function to show a new one.
 */
export function useFlash(): [Flash, (kind: "success" | "error", text: string) => void] {
  const [flash, setFlash] = useState<Flash>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);

  const show = useCallback((kind: "success" | "error", text: string) => {
    clearTimeout(timer.current ?? undefined);
    setFlash({ kind, text });
    timer.current = setTimeout(() => setFlash(null), FLASH_DURATION_MS);
  }, []);

  return [flash, show];
}

/**
 * Shows a Flash, if there is one.
 * @param props.flash - From useFlash.
 */
export function FlashMessage({ flash }: { flash: Flash }) {
  const look = useLookClasses();
  if (!flash) return null;
  return (
    <div role="status" className={`mt-3 px-3 py-2 text-sm ${look.flash} ${look.flashTones[flash.kind]}`}>
      {flash.text}
    </div>
  );
}

/**
 * A thin progress bar.
 * @param props.fraction - How far along, 0 to 1.
 */
export function ProgressBar({ fraction }: { fraction: number }) {
  return (
    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
      <div className="h-full bg-orange-500 transition-[width]" style={{ width: `${Math.round(fraction * 100)}%` }} />
    </div>
  );
}

/**
 * Two or three mutually exclusive choices as one segmented control.
 * @param props.options - Values and their labels.
 * @param props.value - The chosen value.
 * @param props.onChange - Called with the new value.
 * @param props.disabled - Grey it out and ignore taps.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          disabled={disabled}
          aria-pressed={option.value === value}
          className={`min-h-10 rounded-md text-sm font-semibold transition disabled:opacity-40 ${
            option.value === value ? "bg-slate-700 text-white" : "text-slate-400 hover:text-slate-200"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Tap to pick files, or drop them on it from a laptop.
 * @param props.label - Main text.
 * @param props.hint - Smaller text under it.
 * @param props.accept - File input accept string.
 * @param props.multiple - Allow several files.
 * @param props.onFiles - Called with the picked/dropped files (dropped ones filtered by `accept`'s type prefix).
 * @param props.disabled - Ignore taps and drops (while uploading).
 */
export function DropZone({
  label,
  hint,
  accept,
  multiple = false,
  onFiles,
  disabled = false,
}: {
  label: string;
  hint?: string;
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  const look = useLookClasses();
  const [dragging, setDragging] = useState(false);
  // "image/*" -> "image/", so drops of other kinds are ignored like the picker would
  const typePrefix = accept.replace("*", "");

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const files = [...event.dataTransfer.files].filter((file) => file.type.startsWith(typePrefix));
    onFiles(multiple ? files : files.slice(0, 1));
  };

  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`flex min-h-24 cursor-pointer flex-col items-center justify-center border-2 border-dashed px-4 py-5 text-center transition ${look.dropZone} ${
        dragging ? look.dropZoneDragging : look.dropZoneIdle
      } ${disabled ? "pointer-events-none opacity-50" : ""}`}
    >
      <span className="text-sm font-medium">{label}</span>
      {hint && <span className={`mt-1 text-xs ${look.dropZoneHint}`}>{hint}</span>}
      <input
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          // cleared so picking the same file again still fires a change
          event.target.value = "";
        }}
      />
    </label>
  );
}
