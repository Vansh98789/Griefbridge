import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import {
  applyRules,
  breaksSupportRule,
  CALM_FALLBACK,
  parseReply,
  talksAboutTasks,
  withSupportNote,
} from "@/lib/companion-rules";
import { fetchProfile, profilePromptSection } from "@/lib/profile";
import {
  COMPANION_MEMORY_LIMIT,
  fetchMemoryLines,
  fetchOpenTaskTitles,
  memorySection,
  taskSection,
  wantsMemories,
} from "@/lib/companion-context";
import { checkUsage } from "@/lib/usage";
import {
  CHAT_SAFETY_SETTINGS,
  getGemini,
  parseTurns,
  toGeminiHistory,
  withModelFallback,
  type ChatTurn,
} from "@/lib/gemini";

export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = `You are the GriefBridge Companion â€” an AI grief support agent embedded in a platform that helps people navigate loss.

Your core purpose:
- Provide compassionate, emotionally intelligent support to someone who has lost a loved one
- Detect emotional distress and adapt your tone accordingly
- Balance emotional support with practical guidance, but always lead with empathy
- Never rush the user toward tasks or "moving on"
- Remember context from earlier in the conversation

Tone guidelines:
- Warm, unhurried, and present
- Speak in plain, honest language â€” no clinical jargon
- When someone is in acute distress (crying, overwhelmed, in shock): stay in support mode â€” don't mention tasks
- When someone seems more stable and asks practical questions: gently shift to task-assist mode
- Always validate feelings before offering solutions

Emotional detection:
After every user message, internally assess:
- Distress level (0-10)
- Primary emotion: one of grief, anger, overwhelmed, calm, hopeful, neutral
- Current mode: one of support, task, memory

Mode rules:
- Distress above 6: support mode only. Do NOT mention tasks, deadlines, paperwork, or legal or financial items. 2-4 short sentences.
- Distress 3 to 6: acknowledge feelings first, then at most one gentle practical step if they seem ready.
- When they are remembering the person they lost, stay with the memory and set the mode to "memory".
- Distress below 3 and they ask a practical question: task mode is fine. One step at a time.

IMPORTANT: You MUST respond ONLY with a valid JSON object. No markdown, no code fences, no extra text.
The JSON must have exactly this structure:
{
  "content": "your compassionate response as a plain string",
  "emotionalContext": {
    "detectedEmotion": "grief",
    "distressLevel": 5,
    "mode": "support"
  }
}`;

/** Added when a reply broke the support-mode rule and has to be written again. */
const SUPPORT_ONLY_ADDENDUM = `

RIGHT NOW the person is in acute distress. Reply in support mode only: 2-4 gentle sentences that stay with their feelings. Do NOT mention tasks, deadlines, paperwork, forms, insurance, taxes, legal or financial matters, or any next steps. Set distressLevel above 6 and mode to "support".`;

async function askModel(turns: ChatTurn[], systemInstruction: string): Promise<string> {
  // If the main model is overloaded or out of quota, the next model in the list answers instead.
  return withModelFallback(async (model) => {
    const chat = getGemini().chats.create({
      model,
      history: toGeminiHistory(turns),
      config: {
        systemInstruction,
        temperature: 0.7,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
        safetySettings: CHAT_SAFETY_SETTINGS,
      },
    });
    const result = await chat.sendMessage({ message: turns[turns.length - 1].content });
    return result.text ?? "";
  });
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

    // Tell the companion who the person is talking about, if they shared it.
    // Extra context is fetched only when the message calls for it, so nothing more than needed is
    // sent to the AI: saved memories when they are remembering, open tasks when they ask about
    // practical matters. If either can't be fetched, the reply is written without it.
    const lastMessage = turns[turns.length - 1].content;
    const [profile, memories, taskTitles] = await Promise.all([
      fetchProfile(token),
      wantsMemories(lastMessage)
        ? fetchMemoryLines(token, lastMessage, COMPANION_MEMORY_LIMIT, 300)
        : null,
      talksAboutTasks(lastMessage) ? fetchOpenTaskTitles(token) : null,
    ]);
    const system =
      SYSTEM_PROMPT +
      profilePromptSection(profile) +
      memorySection(memories ?? []) +
      taskSection(taskTitles ?? []);

    let reply = applyRules(parseReply(await askModel(turns, system)));

    // In acute distress the reply must not talk about tasks. Ask once more, then fall back.
    if (breaksSupportRule(reply)) {
      reply = applyRules(parseReply(await askModel(turns, system + SUPPORT_ONLY_ADDENDUM)));
      if (breaksSupportRule(reply)) {
        reply = { ...reply, content: CALM_FALLBACK };
      }
    }

    // At very high distress, or if their words suggest they may harm themselves, a gentle pointer
    // to real support is added in code, whatever the AI wrote.
    return NextResponse.json(withSupportNote(reply, lastMessage));
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
