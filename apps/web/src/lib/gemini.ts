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
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
}

/**
 * Tried in order when the main model is overloaded or out of quota. Free-tier models often answer
 * "503 high demand" for minutes at a time; without a fallback every message fails. The defaults
 * answered when this was written; override with GEMINI_FALLBACK_MODELS (comma-separated).
 */
export const DEFAULT_FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash"];

/** The main model first, then the fallbacks, each listed once. */
export function geminiModels(env: Record<string, string | undefined> = process.env): string[] {
  const main = env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const fallbacks =
    env.GEMINI_FALLBACK_MODELS !== undefined
      ? env.GEMINI_FALLBACK_MODELS.split(",").map((name) => name.trim()).filter(Boolean)
      : DEFAULT_FALLBACK_MODELS;
  return [...new Set([main, ...fallbacks])];
}

/**
 * True for errors where another model may well succeed: overloaded (503), out of quota or rate
 * limited (429), a server error (500, 502, 504), or a model that doesn't exist for this key (404).
 * A bad request (400) or a bad key (401, 403) would fail the same way on every model.
 */
export function isRetryableModelError(error: unknown): boolean {
  const status = Number((error as { status?: unknown })?.status);
  if ([404, 429, 500, 502, 503, 504].includes(status)) return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /\b(503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded)\b/i.test(message);
}

/**
 * Runs `call` with each model in turn until one succeeds. Only errors that another model may avoid
 * move on to the next one; anything else is thrown straight away. If every model fails, the last
 * error is thrown.
 */
export async function withModelFallback<T>(
  call: (model: string) => Promise<T>,
  models: string[] = geminiModels()
): Promise<T> {
  let lastError: unknown;
  for (const [index, model] of models.entries()) {
    try {
      return await call(model);
    } catch (error) {
      lastError = error;
      if (!isRetryableModelError(error)) throw error;
      const next = models[index + 1];
      console.warn(`Gemini model ${model} is unavailable right now${next ? `; trying ${next}` : ""}.`);
    }
  }
  throw lastError;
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
