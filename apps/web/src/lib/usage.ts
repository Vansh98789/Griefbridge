import type { UsageCheck } from "@griefbridge/shared";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** How long to wait for the API before letting the message through. */
export const USAGE_CHECK_TIMEOUT_MS = 1500;

const FALLBACK_MESSAGE =
  "You're going a little quicker than we can keep up with. Please wait a moment and try again.";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Counts one conversation message with the API before Gemini is called.
 *
 * It fails open: if there is no token, the API can't be reached, it is slow, or it answers
 * anything other than "limit reached", the message goes through. A problem with the counter must
 * never stop someone from reaching the Companion.
 */
export async function checkUsage(
  token: string | null,
  kind: "chat",
  fetchImpl: FetchLike = fetch
): Promise<UsageCheck> {
  if (!token) return { ok: true };
  try {
    const response = await fetchImpl(`${API_URL}/api/usage/consume`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ kind }),
      signal: AbortSignal.timeout(USAGE_CHECK_TIMEOUT_MS),
    });
    if (response.status !== 429) return { ok: true };

    const data = await response.json().catch(() => null);
    const message =
      typeof data?.detail === "string" && data.detail.trim() ? data.detail : FALLBACK_MESSAGE;
    const retry = Number.parseInt(response.headers.get("Retry-After") ?? "", 10);
    return { ok: false, message, retryAfterSeconds: Number.isFinite(retry) && retry > 0 ? retry : 60 };
  } catch {
    return { ok: true };
  }
}
