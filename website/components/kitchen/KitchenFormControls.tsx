"use client";

import { InputHTMLAttributes, LabelHTMLAttributes, TextareaHTMLAttributes } from "react";

const FIELD_CLASSES =
  "block w-full rounded-[3px] border border-[var(--k-border-default)] bg-[var(--k-neutral-secondary-soft)] px-2.5 py-[7px] text-base sm:text-[13px] text-[var(--k-heading)] placeholder:text-[var(--k-body-subtle)] font-[family-name:var(--k-font-sans)] transition-colors duration-[120ms] focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-[var(--k-border-brand)] focus:border-[var(--k-border-brand)] hover:border-[var(--k-border-default-strong)]";

/**
 * A retro-OS form field label, sized/colored per the design system.
 *
 * @param {LabelHTMLAttributes<HTMLLabelElement>} props - Standard label props.
 * @returns {JSX.Element} The label.
 */
export function KitchenLabel({ className = "", ...rest }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={`block text-[13px] font-medium text-[var(--k-heading)] font-[family-name:var(--k-font-sans)] mb-1.5 ${className}`}
      {...rest}
    />
  );
}

/**
 * A retro-OS recessed text input.
 *
 * @param {InputHTMLAttributes<HTMLInputElement>} props - Standard input props.
 * @returns {JSX.Element} The input.
 */
export function KitchenInput({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${FIELD_CLASSES} ${className}`} {...rest} />;
}

/**
 * A retro-OS recessed textarea.
 *
 * @param {TextareaHTMLAttributes<HTMLTextAreaElement>} props - Standard textarea props.
 * @returns {JSX.Element} The textarea.
 */
export function KitchenTextarea({ className = "", ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${FIELD_CLASSES} resize-y ${className}`} {...rest} />;
}

/**
 * A file picker shown as a tertiary-style button instead of the browser's
 * "choose files / no file chosen" control. The real input stays in the
 * label so clicks, keyboard focus and screen readers still reach it.
 *
 * @param {object} props - Standard input props (type is forced to "file") plus the button text.
 * @param {string} props.label - Text on the button.
 * @returns {JSX.Element} The file picker.
 */
export function KitchenFileInput({
  label,
  className = "",
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string }) {
  return (
    <label
      className={`inline-flex items-center justify-center rounded-[3px] border border-[var(--k-border-default)] bg-[var(--k-neutral-primary-soft)] px-3.5 py-[7px] text-[13px] font-medium text-[var(--k-heading)] font-[family-name:var(--k-font-sans)] cursor-pointer transition-colors duration-[120ms] hover:bg-[var(--k-neutral-secondary-medium)] active:shadow-[inset_0_2px_4px_var(--k-inset-press)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--k-border-brand)] has-[:disabled]:cursor-not-allowed has-[:disabled]:bg-[var(--k-disabled)] has-[:disabled]:text-[var(--k-fg-disabled)] ${className}`}
    >
      <input type="file" className="sr-only" {...rest} />
      {label}
    </label>
  );
}
