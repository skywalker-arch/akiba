/** Returns a same-origin path from a `next` query value, or the fallback. */
export function safeNextPath(raw: string | null, fallback = "/dashboard"): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\")) {
    return raw;
  }

  return fallback;
}
