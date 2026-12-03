import { API_BASE } from "@/lib/api";
import { submitRequest } from "@/lib/http";

/**
 * client for the backend's library endpoint (see pi/docs/api.md): asking to borrow a
 * book off the shelf, which emails tyler.
 */

/** longest each field can be; the backend refuses anything longer. */
export const MAX_BORROWER_NAME_LENGTH = 80;
export const MAX_BORROWER_CONTACT_LENGTH = 120;
export const MAX_BORROW_NOTE_LENGTH = 1000;

/** what the borrow form sends. */
export interface BorrowRequest {
  book_title: string;
  book_author: string;
  name: string;
  contact: string;
  note: string | null;
}

/**
 * asks tyler to borrow a book. resolves once the email's actually gone out.
 *
 * @param {BorrowRequest} request - the book, who's asking, how to reach them, and an optional note.
 * @returns {Promise<void>} resolves when the backend's sent the email.
 * @throws {ApiError} with a message fit to show under the form.
 */
export async function requestBorrow(request: BorrowRequest): Promise<void> {
  await submitRequest(
    `${API_BASE}/library/borrow`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) },
    {
      unreachable: "couldn't reach the server - check your connection and try again",
      rateLimited: "that's a lot of requests from your network - give it a few minutes and try again",
      fallback: "something went wrong - try again in a moment",
    }
  );
}
