import { GoogleGenAI, HarmBlockThreshold, HarmCategory } from "@google/genai";
import type { Content, SafetySetting } from "@google/genai";

let client: GoogleGenAI | null = null;

/** Shared Gemini client (server only). The API key never reaches the browser. */
export function getGemini(): GoogleGenAI {
  if (!client) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("GEMINI_API_KEY is not set.");
    client = new GoogleGenAI({ apiKey });
  }
  return client;
}

/** Model names change often, so this is configurable. See GEMINI_MODEL in .env.example. */
export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
}

/**
 * Grief conversations legitimately mention death and loss, which the default filters can block.
 * Filtering is switched off for these chats on purpose.
 */
export const CHAT_SAFETY_SETTINGS: SafetySetting[] = [
  HarmCategory.HARM_CATEGORY_HARASSMENT,
  HarmCategory.HARM_CATEGORY_HATE_SPEECH,
  HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
  HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
].map((category) => ({ category, threshold: HarmBlockThreshold.BLOCK_NONE }));

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

const MAX_TURNS = 30;
const MAX_MESSAGE_CHARS = 4000;

/**
 * Validates the `messages` array sent by the browser. Returns null if it is unusable
 * (not an array, empty, or not ending with a user message). Keeps only the most recent turns
 * and trims very long messages so a request cannot be made arbitrarily expensive.
 */
export function parseTurns(raw: unknown): ChatTurn[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const turns: ChatTurn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const { role, content } = item as { role?: unknown; content?: unknown };
    if (typeof content !== "string") return null;
    const isAssistant = role === "assistant" || role === "model" || role === "memorial";
    if (!isAssistant && role !== "user") return null;
    turns.push({ role: isAssistant ? "assistant" : "user", content: content.slice(0, MAX_MESSAGE_CHARS) });
  }
  const recent = turns.slice(-MAX_TURNS);
  const last = recent[recent.length - 1];
  return last.role === "user" && last.content.trim() ? recent : null;
}

/**
 * Converts earlier turns (everything except the final user message) into Gemini history.
 * Gemini requires history to start with a user turn and alternate roles, so a leading
 * assistant greeting is dropped and consecutive turns from the same side are merged.
 */
export function toGeminiHistory(turns: ChatTurn[]): Content[] {
  const earlier = turns.slice(0, -1);
  const firstUser = earlier.findIndex((t) => t.role === "user");
  if (firstUser === -1) return [];

  const history: Content[] = [];
  for (const turn of earlier.slice(firstUser)) {
    const role = turn.role === "assistant" ? "model" : "user";
    const previous = history[history.length - 1];
    if (previous && previous.role === role) {
      previous.parts = [{ text: `${previous.parts?.[0]?.text ?? ""}\n\n${turn.content}` }];
    } else {
      history.push({ role, parts: [{ text: turn.content }] });
    }
  }
  return history;
}
