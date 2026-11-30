import type { ButtonHTMLAttributes, ReactNode } from "react";

/** text inputs and textareas in the den's look: ink border on raised paper, red on focus. */
export const DEN_INPUT_CLASS =
  "w-full border border-den-ink bg-den-raised px-3 py-2 text-base text-den-ink placeholder:text-den-faint focus:border-den-accent focus:outline-none sm:text-sm";

/**
 * one labelled field in the den's look.
 *
 * @param {object} props
 * @param {string} props.label - what it asks for.
 * @param {string} props.htmlFor - the input's id.
 * @param {ReactNode} [props.hint] - a line under the label.
 * @param {ReactNode} props.children - the input.
 * @returns {JSX.Element} the field.
 */
export function DenField({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-semibold">
        {label}
      </label>
      {hint && <p className="mt-0.5 font-den-mono text-[11px] text-den-muted">{hint}</p>}
      <div className="mt-1.5">{children}</div>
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
      className={`rounded-full bg-den-ink px-6 py-3 text-base font-semibold text-den-bg transition hover:bg-den-accent active:scale-95 disabled:opacity-40 ${className}`}
      {...props}
    />
  );
}
