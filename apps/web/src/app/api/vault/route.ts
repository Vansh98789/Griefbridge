import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  CHAT_SAFETY_SETTINGS,
  getGemini,
  getGeminiModel,
  parseTurns,
  toGeminiHistory,
} from "@/lib/gemini";
import { fetchProfile, profilePromptSection } from "@/lib/profile";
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

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const MEMORY_LABELS: Record<string, string> = {
  photo: "Photo",
  voice_memo: "Voice memo",
  video: "Video",
  text: "Note",
};
// A caption that is just a file name (IMG_2041.jpg) says nothing about the memory.
const LOOKS_LIKE_FILE_NAME = /\.[a-z0-9]{2,4}$/i;

/** Asks FastAPI for the user's memories most related to `query`. Returns null if unavailable. */
async function findRelevantMemories(
  token: string | null,
  query: string
): Promise<string[] | null> {
  if (!token || !query.trim()) return null;
  try {
    const response = await fetch(`${API_URL}/api/vault/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ query: query.slice(0, 2000), limit: 8 }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    return (data.memories as Array<{ type: string; caption?: string; content?: string }>)
      .map((m) => {
        const caption = m.caption && !LOOKS_LIKE_FILE_NAME.test(m.caption) ? m.caption : "";
        const text = [caption, m.content].filter(Boolean).join(" — ").slice(0, 800);
        return text ? `- ${MEMORY_LABELS[m.type] ?? "Memory"}: ${text}` : "";
      })
      .filter(Boolean);
  } catch (error) {
    console.error("Memory search failed, using fallback context:", error);
    return null;
  }
}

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
      findRelevantMemories(token, lastUserMessage),
      fetchProfile(token),
    ]);
    const fallbackContext = Array.isArray(body?.memoryContext)
      ? (body.memoryContext as unknown[]).filter((m): m is string => typeof m === "string").slice(0, 20)
      : [];
    const contextLines = relevant ?? fallbackContext;

    const memoryContextStr = contextLines.length
      ? `\n\nMemories and context about this person:\n${contextLines.join("\n")}`
      : "";

    const chat = getGemini().chats.create({
      model: getGeminiModel(),
      history: toGeminiHistory(turns),
      config: {
        systemInstruction: MEMORIAL_SYSTEM_PROMPT + profilePromptSection(profile) + memoryContextStr,
        temperature: 0.75,
        maxOutputTokens: 800,
        safetySettings: CHAT_SAFETY_SETTINGS,
      },
    });
    const result = await chat.sendMessage({ message: lastUserMessage });
    const content = (result.text ?? "").trim() || FALLBACK_REPLY;

    return NextResponse.json({ content });
  } catch (error) {
    console.error("Vault API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
