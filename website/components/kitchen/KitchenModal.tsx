"use client";

import { ReactNode, useEffect, useRef } from "react";

interface KitchenModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

/**
 * A floating window-style modal dialog: dimmed backdrop, title bar with a
 * close control, scrollable body, optional footer. Escape closes it.
 *
 * @param {KitchenModalProps} props - Component props.
 * @param {string} props.title - Title-bar label.
 * @param {() => void} props.onClose - Called when the backdrop, close control or Escape is used.
 * @param {ReactNode} props.children - Body content.
 * @param {ReactNode} [props.footer] - Optional footer content (e.g. action buttons).
 * @param {boolean} [props.wide=false] - Use a wider window, for photo-heavy content.
 * @returns {JSX.Element} The modal, including its backdrop.
 */
export default function KitchenModal({ title, onClose, children, footer, wide = false }: KitchenModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // only the topmost dialog closes, so escaping a photo lightbox opened from here leaves this one up
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== dialogRef.current) return;
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(63,20,0,0.55)" }}
      onClick={onClose}
    >
      <div
        className={`w-full ${wide ? "max-w-2xl" : "max-w-lg"} max-h-[88dvh] flex flex-col rounded-[3px] border border-[var(--k-border-default-strong)] bg-[var(--k-neutral-primary-soft)] overflow-hidden`}
        style={{ boxShadow: "var(--k-shadow-window)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-8 flex items-center justify-between gap-2 pl-3 pr-1.5 border-b border-[var(--k-border-default)] bg-[var(--k-menu-bar)] shrink-0">
          <span className="text-[13px] font-semibold text-[var(--k-heading)] font-[family-name:var(--k-font-sans)] truncate">
            {title}
          </span>
          <button
            type="button"
            aria-label="close"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-[2px] border border-transparent text-base leading-none text-[var(--k-heading)] hover:border-[var(--k-border-default)] hover:bg-[var(--k-neutral-secondary-medium)] active:shadow-[inset_0_2px_4px_var(--k-inset-press)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--k-border-brand)]"
          >
            &times;
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
        {footer && (
          <div className="px-5 py-3 border-t border-[var(--k-border-default)] bg-[var(--k-neutral-secondary-soft)] flex justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
