import type { Profile, Relationship } from "@griefbridge/shared";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const RELATIONSHIP_PHRASES: Record<Relationship, string> = {
  parent: "their parent",
  spouse: "their spouse or partner",
  child: "their child",
  sibling: "their sibling",
  grandparent: "their grandparent",
  friend: "their friend",
  other: "someone close to them",
};

/**
 * Makes a name safe to place inside a prompt: no line breaks, control characters, quotes,
 * backticks or backslashes, and a sensible length. The backend already cleans names; this is a
 * second guard for the one place the text meets an AI model.
 */
export function cleanNameForPrompt(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .replace(/[\u0000-\u001f\u007f"`\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/**
 * A short section appended to an AI system prompt so the model knows who the person is talking
 * about. Returns an empty string when nothing is known. The date of passing is deliberately not
 * included: the AI doesn't need it, and it shouldn't bring it up.
 */
export function profilePromptSection(profile: Profile | null | undefined): string {
  if (!profile) return "";
  const name = cleanNameForPrompt(profile.lovedOneName);
  const relationship = profile.relationship ? RELATIONSHIP_PHRASES[profile.relationship] : null;
  if (!name && !relationship) return "";

  const facts = [
    name ? `The person they lost is called "${name}".` : null,
    relationship ? `The person they lost was ${relationship}.` : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    `\n\nAbout the person they lost: ${facts} ` +
    "Use their name naturally and sparingly, only where it feels right, and never in every message. " +
    "Do not guess or invent anything else about them, and do not assume their gender."
  );
}

/** Loads the signed-in user's profile from the API (server side). Returns null if unavailable. */
export async function fetchProfile(token: string | null): Promise<Profile | null> {
  if (!token) return null;
  try {
    const response = await fetch(`${API_URL}/api/profile`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = await response.json();
    return (data.profile as Profile | null) ?? null;
  } catch (error) {
    console.warn(`Profile unavailable, replying without it: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    return null;
  }
}
