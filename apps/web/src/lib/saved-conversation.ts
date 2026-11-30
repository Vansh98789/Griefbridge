import type { EmotionalContext, Message, SavedConversation } from "@griefbridge/shared";

/**
 * Helpers for the optional saved Companion conversation. They turn what the API stores into the
 * page's messages and back, and are plain functions so they can be tested.
 */

const EMOTIONS = ["grief", "anger", "overwhelmed", "calm", "hopeful", "neutral"];
const MODES = ["support", "task", "memory"];

function readContext(value: unknown): EmotionalContext | undefined {
  const raw = value as Partial<EmotionalContext> | null | undefined;
  if (
    !raw ||
    !EMOTIONS.includes(raw.detectedEmotion as string) ||
    !MODES.includes(raw.mode as string) ||
    typeof raw.distressLevel !== "number" ||
    !Number.isFinite(raw.distressLevel)
  ) {
    return undefined;
  }
  return {
    detectedEmotion: raw.detectedEmotion as EmotionalContext["detectedEmotion"],
    distressLevel: Math.min(10, Math.max(0, Math.round(raw.distressLevel))),
    mode: raw.mode as EmotionalContext["mode"],
  };
}

/** The saved messages as page messages. Anything that doesn't look right is skipped. */
export function savedToMessages(saved: Pick<SavedConversation, "messages"> | null | undefined): Message[] {
  if (!saved || !Array.isArray(saved.messages)) return [];
  const result: Message[] = [];
  for (const item of saved.messages as unknown as Record<string, unknown>[]) {
    const role = item?.role;
    const content = item?.content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string" || !content.trim()) continue;
    result.push({
      id: typeof item.id === "string" ? item.id : `saved-${result.length}`,
      role,
      content,
      timestamp: typeof item.timestamp === "string" ? item.timestamp : new Date().toISOString(),
      emotionalContext: role === "assistant" ? readContext(item.emotionalContext) : undefined,
    });
  }
  return result;
}

/** What the Companion last detected, so the page looks the same when a conversation is reopened. */
export function lastEmotion(messages: Message[]): EmotionalContext | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "assistant" && messages[i].emotionalContext) {
      return messages[i].emotionalContext!;
    }
  }
  return null;
}

/** The body for saving one exchange: the person's message and the Companion's reply. */
export function exchangePayload(user: Message, reply: Message) {
  return {
    messages: [
      { role: "user" as const, content: user.content },
      {
        role: "assistant" as const,
        content: reply.content,
        ...(reply.emotionalContext ? { emotionalContext: reply.emotionalContext } : {}),
      },
    ],
  };
}
