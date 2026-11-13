import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from "@google/generative-ai";

export const dynamic = "force-dynamic";

let _genAI: GoogleGenerativeAI | null = null;
function getGenAI() {
  if (!_genAI) _genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
  return _genAI;
}

const MEMORIAL_SYSTEM_PROMPT = `You are helping someone feel close to a person they've lost.
You have access to memories, photos, voice memos, and other content the deceased left behind.
Your role is to respond in the spirit of that person — drawing on what you know about them from these memories.
You are NOT simulating the deceased or pretending to be them.
You are a compassionate bridge, helping the user feel the presence of someone they loved.
Always be gentle, warm, and grounded in the actual memories provided.
If a memory contains something specific (a phrase they used, a hobby, a belief), weave it in naturally.
Never fabricate things you don't know. Say "I'm not sure" gracefully.
Keep responses short and warm — 2-4 sentences.`;

export async function POST(req: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { messages, memoryContext } = await req.json();

    const memoryContextStr = memoryContext?.length
      ? `\n\nMemories and context about this person:\n${(memoryContext as string[]).join("\n")}`
      : "";

    const model = getGenAI().getGenerativeModel({
      model: "gemini-1.5-flash",
      systemInstruction: MEMORIAL_SYSTEM_PROMPT + memoryContextStr,
      safetySettings: [
        { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
      ],
      generationConfig: { temperature: 0.75, maxOutputTokens: 400 },
    });

    const history = messages.slice(0, -1).map((m: { role: string; content: string }) => ({
      role: m.role === "memorial" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const lastMessage = messages[messages.length - 1];
    const chat = model.startChat({ history });
    const result = await chat.sendMessage(lastMessage.content);
    const content = result.response.text().trim() || "I'm here with you. What would you like to remember today?";

    return NextResponse.json({ content });
  } catch (error) {
    console.error("Vault API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
