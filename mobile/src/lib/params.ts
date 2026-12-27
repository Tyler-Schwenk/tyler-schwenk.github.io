/** an id from a link, or null when it's missing or isn't one. */
export function idParam(raw: string | undefined): number | null {
  return raw !== undefined && /^\d+$/.test(raw) ? Number(raw) : null;
}
