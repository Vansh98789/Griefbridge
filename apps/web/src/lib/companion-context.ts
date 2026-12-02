/**
 * Extra context for the Companion and the memorial chat: things the person has saved about the one
 * they lost, and a few open tasks. Both are fetched from the API only when the message calls for
 * them, so nothing more than needed is sent to the AI, and either one failing simply leaves it out.
 *
 * The pure functions (what triggers a lookup, how text is made safe and worded for the prompt)
 * are separate from the fetching so they can be tested without a network.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** How long to wait for the API before answering without the extra context. A memory search makes a
 * few database round-trips and one Gemini embedding call, which together can take several seconds. */
export const CONTEXT_TIMEOUT_MS = 10000;

export const COMPANION_MEMORY_LIMIT = 3;
export const COMPANION_TASK_LIMIT = 3;

const MEMORY_LABELS: Record<string, string> = {
  photo: "Photo",
  voice_memo: "Voice memo",
  video: "Video",
  text: "Note",
};

// A caption that is just a file name (IMG_2041.jpg) says nothing about the memory.
const LOOKS_LIKE_FILE_NAME = /\.[a-z0-9]{2,4}$/i;

/** Words that suggest the person is remembering, so saved memories may help. */
const REMEMBERING =
  /\b(remember(ed|ing)?|remind(s|ed)?|memor(y|ies)|miss(ed|es|ing)?|used to|photos?|pictures?|recordings?|voice ?mail|stor(y|ies)|laugh(ed|ing|s)?|favou?rites?|loved to|would always|reminisc\w*)\b/i;

export function wantsMemories(text: string): boolean {
  return REMEMBERING.test(text);
}

/** Makes saved text safe to place inside a prompt: no control characters or line breaks. */
export function cleanForPrompt(text: string | null | undefined, limit: number): string {
  if (!text) return "";
  return text
    .replace(/[\u0000-\u001f\u007f`\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

export interface SavedMemory {
  type: string;
  caption?: string | null;
  content?: string | null;
}

/** One line per memory: "- Photo: At the lake — A man fishing at sunrise." Empty ones are dropped. */
export function memoryLines(memories: SavedMemory[], perMemoryLimit = 800): string[] {
  return memories
    .map((memory) => {
      const caption =
        memory.caption && !LOOKS_LIKE_FILE_NAME.test(memory.caption) ? memory.caption : "";
      const text = [caption, memory.content].filter(Boolean).join(" \u2014 ");
      const clean = cleanForPrompt(text, perMemoryLimit);
      return clean ? `- ${MEMORY_LABELS[memory.type] ?? "Memory"}: ${clean}` : "";
    })
    .filter(Boolean);
}

/** The prompt section for the Companion's memory mode. Empty when there is nothing to add. */
export function memorySection(lines: string[]): string {
  if (!lines.length) return "";
  return (
    "\n\nThings this person has saved about the one they lost:\n" +
    `${lines.join("\n")}\n` +
    "Use at most one of these, and only if it truly fits what they are saying. Say it is something " +
    "they saved. Never add details that are not written above. If none fits, don't mention them. " +
    'When you do draw on a memory, set the mode to "memory".'
  );
}

/** The prompt section about open tasks. Empty when there are none. */
export function taskSection(titles: string[]): string {
  const clean = titles.map((title) => cleanForPrompt(title, 120)).filter(Boolean);
  if (!clean.length) return "";
  return (
    "\n\nSome things still open on their checklist:\n" +
    `${clean.map((title) => `- ${title}`).join("\n")}\n` +
    "They have asked about something practical. Only if their distress is below 3, you may gently " +
    "mention at most one of these as an option, never as a demand or a deadline. Otherwise leave " +
    "them out."
  );
}

/** One short line for the log: the error's name and message (and network code), not the whole object. */
export function describeFailure(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as { cause?: { code?: unknown } }).cause?.code;
    return `${error.name}: ${error.message}${code ? ` (${String(code)})` : ""}`;
  }
  return String(error);
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Asks the API for the saved memories most related to `query`. Returns null if unavailable
 * (no token, an error, or too slow) so the caller can carry on without them.
 */
export async function fetchMemoryLines(
  token: string | null,
  query: string,
  limit: number,
  perMemoryLimit = 800,
  fetchImpl: FetchLike = fetch
): Promise<string[] | null> {
  if (!token || !query.trim()) return null;
  try {
    const response = await fetchImpl(`${API_URL}/api/vault/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ query: query.slice(0, 2000), limit }),
      signal: AbortSignal.timeout(CONTEXT_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data?.memories) ? memoryLines(data.memories, perMemoryLimit) : null;
  } catch (error) {
    console.warn(`Memory search unavailable, replying without saved memories: ${describeFailure(error)}`);
    return null;
  }
}

/** Titles of the next few open tasks, or null if unavailable. */
export async function fetchOpenTaskTitles(
  token: string | null,
  fetchImpl: FetchLike = fetch
): Promise<string[] | null> {
  if (!token) return null;
  try {
    const response = await fetchImpl(`${API_URL}/api/dashboard/summary`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(CONTEXT_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!Array.isArray(data?.nextUp)) return null;
    return data.nextUp
      .map((task: { title?: unknown }) => (typeof task?.title === "string" ? task.title : ""))
      .filter(Boolean)
      .slice(0, COMPANION_TASK_LIMIT);
  } catch (error) {
    console.warn(`Task lookup unavailable, replying without open tasks: ${describeFailure(error)}`);
    return null;
  }
}
