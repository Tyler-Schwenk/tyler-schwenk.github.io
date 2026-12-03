"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, MouseEvent } from "react";
import type { OwnedBook } from "@/app/library/libraryData";
import {
  MAX_BORROW_NOTE_LENGTH,
  MAX_BORROWER_CONTACT_LENGTH,
  MAX_BORROWER_NAME_LENGTH,
  requestBorrow,
} from "@/app/library/libraryApi";
import { ApiError } from "@/lib/http";
import styles from "./library.module.css";

type BorrowStatus = "editing" | "sending" | "sent";

const UNKNOWN_FAILURE = "something went wrong - try again in a moment";

/**
 * A modal form for asking to borrow one book off the shelf: name, how to reach them, and
 * an optional note (like a book they'd trade). sending emails tyler through the backend.
 * opens as soon as it mounts; mount a fresh one (keyed by book) for each request so the
 * form starts empty. closes on the close button, Escape, or a click on the backdrop.
 *
 * @param {object} props - Component props.
 * @param {OwnedBook} props.book - The book they want.
 * @param {() => void} props.onClose - Called once the dialog's closed, however it closed.
 * @returns {JSX.Element} The dialog.
 */
export default function BorrowDialog({ book, onClose }: { book: OwnedBook; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<BorrowStatus>("editing");
  const [error, setError] = useState<string | null>(null);

  // strict mode runs this twice, and showModal on an open dialog throws in older browsers
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  /** closes the dialog; its close event then tells the parent. */
  const close = () => dialogRef.current?.close();

  /** a click that lands on the dialog element itself is on the backdrop, outside the card. */
  const handleDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close();
  };

  /** sends the request, then shows the thanks or the reason it failed. */
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus("sending");
    setError(null);
    try {
      await requestBorrow({
        book_title: book.title,
        book_author: book.author,
        name: name.trim(),
        contact: contact.trim(),
        note: note.trim() || null,
      });
      setStatus("sent");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : UNKNOWN_FAILURE);
      setStatus("editing");
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.borrowDialog}
      aria-labelledby="borrow-heading"
      onClose={onClose}
      onClick={handleDialogClick}
    >
      <div className={styles.borrowCard}>
        <p className={styles.kicker}>Ask to borrow</p>
        <h2 id="borrow-heading" className={styles.borrowHeading}>{book.title}</h2>
        <p className={styles.entryAuthor}>{book.author}</p>

        {status === "sent" ? (
          <>
            <p className={styles.borrowSent} role="status">
              Sent! I&apos;ll get back to you soon.
            </p>
            <div className={styles.borrowActions}>
              <button type="button" className={styles.borrowSubmit} onClick={close} autoFocus>
                Done
              </button>
            </div>
          </>
        ) : (
          <form className={styles.borrowForm} onSubmit={handleSubmit}>
            <label className={styles.borrowField}>
              <span className={styles.borrowLabel}>Your name</span>
              <input
                className={styles.borrowInput}
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={MAX_BORROWER_NAME_LENGTH}
                autoComplete="name"
                required
                autoFocus
              />
            </label>
            <label className={styles.borrowField}>
              <span className={styles.borrowLabel}>How to reach you</span>
              <input
                className={styles.borrowInput}
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                maxLength={MAX_BORROWER_CONTACT_LENGTH}
                placeholder="email, phone, carrier pidgeon..."
                required
              />
            </label>
            <label className={styles.borrowField}>
              <span className={styles.borrowLabel}>Note (optional)</span>
              <textarea
                className={`${styles.borrowInput} ${styles.borrowNote}`}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={MAX_BORROW_NOTE_LENGTH}
                placeholder="want to trade one of yours?"
                rows={3}
              />
            </label>
            {error && (
              <p className={styles.borrowError} role="alert">
                {error}
              </p>
            )}
            <div className={styles.borrowActions}>
              <button type="button" className={styles.borrowCancel} onClick={close}>
                Cancel
              </button>
              <button type="submit" className={styles.borrowSubmit} disabled={status === "sending"}>
                {status === "sending" ? "Sending..." : "Send request"}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
