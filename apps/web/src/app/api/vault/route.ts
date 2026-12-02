import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  CHAT_SAFETY_SETTINGS,
  getGemini,
  parseTurns,
  toGeminiHistory,
  withModelFallback,
} from "@/lib/gemini";
import { fetchProfile, profilePromptSection } from "@/lib/profile";
import { fetchMemoryLines } from "@/lib/companion-context";
import {
  MEMORIAL_CRISIS_ADDENDUM,
  suggestsSelfHarm,
  URGENT_SUPPORT_NOTE,
} from "@/lib/companion-rules";
import { checkUsage } from "@/lib/usage";

export const dynamic = "force-dynamic";

const MEMORIAL_SYSTEM_PROMPT = `You are helping someone feel close to a person they've lost.
You have access to memories, photos, voice memos, and other content the person they lost left behind.
Your role is to respond in the spirit of that person — drawing on what you know about them from these memories.
You are NOT simulating the person they lost or pretending to be them.
You are a compassionate bridge, helping the user feel the presence of someone they loved.
Always be gentle, warm, and grounded in the actual memories provided.
If a memory contains something specific (a phrase they used, a hobby, a belief), weave it in naturally.
Never fabricate things you don't know. Say "I'm not sure" gracefully.
Keep responses short and warm — 2-4 sentences.`;

const FALLBACK_REPLY = "I'm here with you. What would you like to remember today?";

export async function POST(req: NextRequest) {
  try {
    const { userId, getToken } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const turns = parseTurns(body?.messages);
    if (!turns) {
      return NextResponse.json({ error: "Invalid messages" }, { status: 400 });
    }

    // Count this message before any AI is called. A problem with the counter never blocks anyone.
    const token = await getToken();
    const usage = await checkUsage(token, "chat");
    if (!usage.ok) {
      return NextResponse.json(
        { error: "rate_limited", message: usage.message },
        { status: 429, headers: { "Retry-After": String(usage.retryAfterSeconds) } }
      );
    }

    // Find the memories most relevant to what was just said. If the search is unavailable,
    // fall back to the captions the browser sent so the chat still works.
    const lastUserMessage = turns[turns.length - 1].content;
    const [relevant, profile] = await Promise.all([
      fetchMemoryLines(token, lastUserMessage, 8),
      fetchProfile(token),
    ]);
    const fallbackContext = Array.isArray(body?.memoryContext)
      ? (body.memoryContext as unknown[]).filter((m): m is string => typeof m === "string").slice(0, 20)
      : [];
    const contextLines = relevant ?? fallbackContext;

    const memoryContextStr = contextLines.length
      ? `\n\nMemories and context about this person:\n${contextLines.join("\n")}`
      : "";

    const systemInstruction =
      MEMORIAL_SYSTEM_PROMPT +
      profilePromptSection(profile) +
      memoryContextStr +
      (suggestsSelfHarm(lastUserMessage) ? MEMORIAL_CRISIS_ADDENDUM : "");
    // If the main model is overloaded or out of quota, the next model in the list answers instead.
    const text = await withModelFallback(async (model) => {
      const chat = getGemini().chats.create({
        model,
        history: toGeminiHistory(turns),
        config: {
          systemInstruction,
          temperature: 0.75,
          maxOutputTokens: 800,
          safetySettings: CHAT_SAFETY_SETTINGS,
        },
      });
      const result = await chat.sendMessage({ message: lastUserMessage });
      return result.text ?? "";
    });
    const reply = text.trim() || FALLBACK_REPLY;
    // If their words suggest they may harm themselves, a gentle pointer to real support is added
    // in code, whatever the AI wrote.
    const content = suggestsSelfHarm(lastUserMessage) ? `${reply}\n\n${URGENT_SUPPORT_NOTE}` : reply;

    return NextResponse.json({ content });
  } catch (error) {
    console.error("Vault API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
