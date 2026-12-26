"use client";

import { useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from "react";

/** text inputs and textareas in the den's look: ink border on raised paper, red on focus or when wrong. */
export const DEN_INPUT_CLASS =
  "w-full border border-den-ink bg-den-raised px-3 py-2 text-base text-den-ink placeholder:text-den-faint focus:border-den-accent focus:outline-none aria-[invalid=true]:border-den-accent sm:text-sm";

// a character counter's only worth the noise once they're this far into the limit
const CHAR_COUNT_SHOW_FRACTION = 0.8;

/** a link with the den's red underline, for links and link-styled buttons in running text. */
export const DEN_LINK_CLASS = "border-b border-den-accent text-den-ink transition-colors hover:text-den-accent-soft";

/**
 * the id a field's error line gets, so its input can point at it.
 *
 * @param {string} inputId - the input's id.
 * @returns {string} the error line's id.
 */
function errorId(inputId: string): string {
  return `${inputId}-error`;
}

/**
 * the aria props an input needs for its field's error: marks it invalid and points screen
 * readers at the message. spread onto the input.
 *
 * @param {string} inputId - the input's id (the field's htmlFor).
 * @param {string | null | undefined} error - the field's error, if any.
 * @returns {object} aria-invalid and aria-describedby, or nothing while it's fine.
 */
export function fieldErrorProps(inputId: string, error: string | null | undefined) {
  if (!error) return {};
  return { "aria-invalid": true, "aria-describedby": errorId(inputId) } as const;
}

/**
 * one labelled field in the den's look, with an optional hint under the label and an
 * error under the input. give the input fieldErrorProps(htmlFor, error) so it's tied up.
 *
 * @param {object} props
 * @param {string} props.label - what it asks for.
 * @param {string} props.htmlFor - the input's id.
 * @param {ReactNode} [props.hint] - a line under the label.
 * @param {string | null} [props.error] - what's wrong with it, shown in red under the input.
 * @param {boolean} [props.optional] - marks it optional beside the label.
 * @param {ReactNode} [props.aside] - something on the label's right (a counter, a link).
 * @param {ReactNode} props.children - the input.
 * @returns {JSX.Element} the field.
 */
export function DenField({
  label,
  htmlFor,
  hint,
  error,
  optional = false,
  aside,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="block text-sm font-semibold">
          {label}
          {optional && <span className="ml-2 font-den-mono text-[10px] font-normal uppercase text-den-faint">optional</span>}
        </label>
        {aside}
      </div>
      {hint && <p className="mt-0.5 font-den-mono text-[11px] text-den-muted">{hint}</p>}
      <div className="mt-1.5">{children}</div>
      {error && (
        <p id={errorId(htmlFor)} className="mt-1 text-xs text-den-accent-soft">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * how many characters are left, for a field with a limit. only shows once they're close.
 *
 * @param {object} props
 * @param {number} props.length - characters typed.
 * @param {number} props.max - the limit.
 * @returns {JSX.Element | null} the counter.
 */
export function CharCount({ length, max }: { length: number; max: number }) {
  if (length < max * CHAR_COUNT_SHOW_FRACTION) return null;
  return (
    <span className={`font-den-mono text-[10px] ${length >= max ? "text-den-accent-soft" : "text-den-faint"}`}>
      {length}/{max}
    </span>
  );
}

/**
 * a password input with a show/hide toggle inside it, so a phone user can check what they
 * typed. takes the usual input props; the type's handled here.
 *
 * @param {InputHTMLAttributes<HTMLInputElement>} props - the usual input props (not type).
 * @returns {JSX.Element} the input and its toggle.
 */
export function PasswordInput({ className = "", ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input type={shown ? "text" : "password"} className={`${DEN_INPUT_CLASS} pr-16 ${className}`} {...props} />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-pressed={shown}
        aria-label={shown ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 px-3 font-den-mono text-[10px] uppercase text-den-muted transition-colors hover:text-den-accent-soft"
      >
        {shown ? "Hide" : "Show"}
      </button>
    </div>
  );
}

/**
 * the den's big round ink button, for a form's submit. type="submit" unless told otherwise.
 *
 * @param {ButtonHTMLAttributes<HTMLButtonElement>} props - the usual button props.
 * @returns {JSX.Element} the button.
 */
export function DenButton({ className = "", type = "submit", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`den-button rounded-full bg-den-ink px-6 py-3 text-base font-semibold text-den-bg transition hover:bg-den-accent active:scale-95 disabled:opacity-40 ${className}`}
      {...props}
    />
  );
}

/** one tab in a DenTabs bar. */
export type DenTab<T extends string> = { id: T; label: string };

/**
 * the ids a tab and its panel share, so each can point at the other.
 *
 * @param {string} idPrefix - the bar's prefix.
 * @param {string} tab - the tab's id.
 * @returns {{ tabId: string, panelId: string }} the two ids.
 */
function tabIds(idPrefix: string, tab: string) {
  return { tabId: `${idPrefix}-tab-${tab}`, panelId: `${idPrefix}-panel-${tab}` };
}

/**
 * the props a tab's panel needs, to go with DenTabs. spread onto the panel's wrapper.
 *
 * @param {string} idPrefix - the same prefix the bar got.
 * @param {string} tab - which tab it's the panel for.
 * @returns {object} role, id and aria-labelledby.
 */
export function tabPanelProps(idPrefix: string, tab: string) {
  const { tabId, panelId } = tabIds(idPrefix, tab);
  return { role: "tabpanel", id: panelId, "aria-labelledby": tabId, tabIndex: 0 } as const;
}

/**
 * a row of tabs in mono caps with a red underline on the picked one. a proper tablist:
 * arrow keys, Home and End move between tabs, and only the picked one's in the tab order.
 *
 * @param {object} props
 * @param {DenTab<T>[]} props.tabs - the tabs, in order.
 * @param {T} props.value - the picked one.
 * @param {(tab: T) => void} props.onChange - picks one.
 * @param {string} props.idPrefix - for the tab and panel ids (see tabPanelProps).
 * @param {string} props.label - what the tabs are, for screen readers.
 * @param {string} [props.className] - extra classes on the bar.
 * @returns {JSX.Element} the tab bar.
 */
export function DenTabs<T extends string>({
  tabs,
  value,
  onChange,
  idPrefix,
  label,
  className = "",
}: {
  tabs: DenTab<T>[];
  value: T;
  onChange: (tab: T) => void;
  idPrefix: string;
  label: string;
  className?: string;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const moveTo = (index: number) => {
    const wrapped = (index + tabs.length) % tabs.length;
    onChange(tabs[wrapped].id);
    buttons.current[wrapped]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const moves: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    moveTo(moves[event.key]);
  };

  return (
    <div role="tablist" aria-label={label} className={`flex gap-6 overflow-x-auto border-b border-den-line font-den-mono text-[11px] uppercase ${className}`}>
      {tabs.map((tab, index) => {
        const active = tab.id === value;
        const { tabId, panelId } = tabIds(idPrefix, tab.id);
        return (
          <button
            key={tab.id}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            role="tab"
            id={tabId}
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`-mb-px shrink-0 border-b-2 pb-2 transition-colors ${
              active ? "border-den-accent text-den-ink" : "border-transparent text-den-muted hover:text-den-accent-soft"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
