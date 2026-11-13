import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from "@google/generative-ai";
import type { EmotionalContext } from "@griefbridge/shared";

export const dynamic = "force-dynamic";

let _genAI: GoogleGenerativeAI | null = null;
function getGenAI() {
  if (!_genAI) _genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
  return _genAI;
}

const SYSTEM_PROMPT = `You are the GriefBridge Companion — an AI grief support agent embedded in a platform that helps people navigate loss.

Your core purpose:
- Provide compassionate, emotionally intelligent support to someone who has lost a loved one
- Detect emotional distress and adapt your tone accordingly
- Balance emotional support with practical guidance, but always lead with empathy
- Never rush the user toward tasks or "moving on"
- Remember context from earlier in the conversation

Tone guidelines:
- Warm, unhurried, and present
- Speak in plain, honest language — no clinical jargon
- When someone is in acute distress (crying, overwhelmed, in shock): stay in support mode — don't mention tasks
- When someone seems more stable and asks practical questions: gently shift to task-assist mode
- Always validate feelings before offering solutions

Emotional detection:
After every user message, internally assess:
- Distress level (0-10)
- Primary emotion: one of grief, anger, overwhelmed, calm, hopeful, neutral
- Current mode: one of support, task, memory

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

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { messages } = await req.json();

    const model = getGenAI().getGenerativeModel({
      model: "gemini-1.5-flash",
      systemInstruction: SYSTEM_PROMPT,
      safetySettings: [
        { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
      ],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 600,
        responseMimeType: "application/json",
      },
    });

    // Convert messages to Gemini format
    const history = messages.slice(0, -1).map((m: { role: string; content: string }) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const lastMessage = messages[messages.length - 1];
    const chat = model.startChat({ history });
    const result = await chat.sendMessage(lastMessage.content);
    const rawText = result.response.text();

    let parsed: { content: string; emotionalContext: EmotionalContext };
    try {
      // Strip any accidental markdown code fences
      const cleaned = rawText.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = {
        content: "I'm here with you. Take your time — there's no rush here.",
        emotionalContext: { detectedEmotion: "calm", distressLevel: 0, mode: "support" },
      };
    }

    return NextResponse.json(parsed);
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
