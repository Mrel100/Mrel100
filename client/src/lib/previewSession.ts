/** Extracts the managed preview session from the runtime cookie mirror. */
export function getPreviewSessionToken(rawCookie: string | null, cookieName: string): string | null {
  if (!rawCookie) return null;
  const prefix = `${cookieName}=`;
  const match = rawCookie
    .split(";")
    .map(value => value.trim())
    .find(value => value.startsWith(prefix));
  return match?.slice(prefix.length) || null;
}
