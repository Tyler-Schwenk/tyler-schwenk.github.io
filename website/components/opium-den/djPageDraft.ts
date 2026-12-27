import { DJ_GUEST_LINK_LABEL_MAX_LENGTH, type DjGuestLink, type DjGuestMe } from "@/app/opium-den/djApi";

/** editing a dj's public page, shared by the site's booth and the phone app's. */

/** what the page's form edits, as typed. */
export type PageDraft = { name: string; bio: string; links: DjGuestLink[] };

/** the form's starting point: the saved page, blanks for what isn't set. */
export function draftFrom(me: DjGuestMe): PageDraft {
  return { name: me.name, bio: me.bio ?? "", links: me.links };
}

/** a short name for a link nobody labelled: its site, like "soundcloud.com", or the address itself if it won't parse. */
function labelFromUrl(url: string): string {
  try {
    const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    return new URL(withScheme).hostname.replace(/^www\./, "").slice(0, DJ_GUEST_LINK_LABEL_MAX_LENGTH);
  } catch {
    return url.slice(0, DJ_GUEST_LINK_LABEL_MAX_LENGTH);
  }
}

/**
 * the draft as PATCH /dj/guests/me wants it: trimmed, empty link rows left out, and a link
 * without a label named after its site (the backend won't take a blank one).
 */
export function draftBody(draft: PageDraft): PageDraft {
  const links = draft.links
    .map((link) => ({ label: link.label.trim(), url: link.url.trim() }))
    .filter((link) => link.url || link.label)
    .map((link) => ({ ...link, label: link.label || labelFromUrl(link.url) }));
  return { name: draft.name.trim(), bio: draft.bio.trim(), links };
}

/** what's stopping the draft from saving, or null when it can go. */
export function draftProblem(draft: PageDraft): string | null {
  if (!draft.name.trim()) return "Your DJ name can't be empty.";
  if (draft.links.some((link) => link.label.trim() && !link.url.trim()))
    return "A link's missing its address. Paste one in, or remove that row.";
  return null;
}
