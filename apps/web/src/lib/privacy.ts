/**
 * What GriefBridge does with a person's information, in plain words, for the Settings page.
 * Kept as data so the wording can be checked, and so it can follow the real setup (for example
 * Google's free or paid plan) instead of promising something that isn't true.
 */

export type GeminiTier = "free" | "paid";

/**
 * Which Gemini plan this service runs on, from NEXT_PUBLIC_GEMINI_TIER. Anything other than
 * "paid" counts as free: the cautious default, so the page never claims more protection than
 * it can back up.
 */
export function geminiTier(value: string | undefined): GeminiTier {
  return value?.trim().toLowerCase() === "paid" ? "paid" : "free";
}

export interface DataRecipient {
  id: "gemini" | "groq" | "clerk" | "database" | "files";
  name: string;
  /** What is sent to, or kept by, this service. */
  sees: string[];
  note: string;
}

export function dataRecipients(tier: GeminiTier): DataRecipient[] {
  return [
    {
      id: "gemini",
      name: "Google Gemini (AI)",
      sees: [
        "What you write in the Companion and in the memorial chat",
        "Photos, and pages of scanned documents, so they can be read or described",
        "Voice memos and videos that Groq can't take (.mov files, files over 25 MB, or when Groq fails), so a transcript can be written. The copy sent is deleted from Google's file store right after",
        "Short pieces of the text saved with your memories, so they can be searched",
        "A few of your saved memories, only when you talk about remembering",
        "The titles of a few open tasks, only when you ask about practical matters",
        "Earlier Companion messages, if you turn on keeping your conversation (they are sent again as it continues)",
      ],
      note:
        tier === "paid"
          ? "This service uses Google's paid plan. Google's terms say content sent on the paid plan isn't used to improve its products."
          : "This service uses Google's free plan. Under Google's terms for free use, what is sent can be used to improve Google's products, and people at Google may read it. If that doesn't feel right for something you want to share, please leave it out.",
    },
    {
      id: "groq",
      name: "Groq (AI)",
      sees: [
        "The text of your documents, so tasks and alerts can be found",
        "Voice memos and videos, so a transcript can be written",
        "Details from a document, when you ask for a letter to be drafted",
      ],
      note: "Please read Groq's current terms to see how it handles this information.",
    },
    {
      id: "clerk",
      name: "Clerk (signing in)",
      sees: ["Your sign-in details, such as your email address"],
      note: "To close your sign-in account as well, use Manage account in the profile menu.",
    },
    {
      id: "database",
      name: "This service's database",
      sees: [
        "Everything you save: your details, the text read from your documents, tasks, notes, transcripts and drafts",
      ],
      note: "Removing everything on this page deletes all of it.",
    },
    {
      id: "files",
      name: "File storage (if switched on)",
      sees: ["The original files you upload"],
      note: "Kept in a private store and opened only through links that stop working after about an hour.",
    },
  ];
}

/** Plain statements about what is held back from the AI, and what is shared on purpose. */
export const WHAT_THE_AI_DOES_NOT_GET: string[] = [
  "The date your loved one passed is never sent to an AI service.",
  "When a letter is drafted, your loved one's name isn't sent either. It is filled in afterwards, here.",
];

export const SHARED_ON_PURPOSE =
  "Their name, and who they were to you, are shared with the Companion and the memorial chat so they can speak with care.";

/** The word the user types to confirm removing everything. It must match the server. */
export const DELETE_WORD = "DELETE";

export function canConfirmDelete(typed: string): boolean {
  return typed.trim() === DELETE_WORD;
}

/** e.g. griefbridge-export-2026-11-29.json, using the user's own local date. */
export function exportFileName(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `griefbridge-export-${now.getFullYear()}-${month}-${day}.json`;
}
