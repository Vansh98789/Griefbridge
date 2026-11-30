import type { EmotionalContext } from "@griefbridge/shared";

/**
 * Rules for the companion's replies, kept in plain functions so they can be tested.
 * They follow .kiro/steering/ai-tone-guidelines.md.
 */

export type Reply = { content: string; emotionalContext: EmotionalContext };

export const CALM_FALLBACK =
  "I'm here with you. There's nothing you need to do right now. Take all the time you need.";

const EMOTIONS: EmotionalContext["detectedEmotion"][] = [
  "grief", "anger", "overwhelmed", "calm", "hopeful", "neutral",
];
const MODES: EmotionalContext["mode"][] = ["support", "task", "memory"];

/** Words that mean a reply is talking about practical matters. */
const TASK_TALK =
  /\b(probate|deadlines?|paperwork|checklist|to-?do|death certificates?|executor|attorneys?|lawyers?|legal|insurance claims?|taxes|tax return|filing|subscriptions?|bank accounts?|estate|notify|cancel)\b/i;

/** Above this distress level the companion stays in support mode and never mentions tasks. */
export const SUPPORT_ONLY_ABOVE = 6;
/** Task mode is only allowed below this distress level. */
export const TASK_MODE_BELOW = 3;

export function talksAboutTasks(text: string): boolean {
  return TASK_TALK.test(text);
}

/** True when a reply breaks the "no tasks while distressed" rule. */
export function breaksSupportRule(reply: Reply): boolean {
  return reply.emotionalContext.distressLevel > SUPPORT_ONLY_ABOVE && talksAboutTasks(reply.content);
}

/** Parses the model's JSON and makes every field safe and in range. */
export function parseReply(raw: string): Reply {
  try {
    const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const data = JSON.parse(cleaned);
    const context = data?.emotionalContext ?? {};
    const distress = Number(context.distressLevel);
    const content = typeof data?.content === "string" ? data.content.trim() : "";
    if (!content) throw new Error("empty reply");
    return {
      content,
      emotionalContext: {
        detectedEmotion: EMOTIONS.includes(context.detectedEmotion) ? context.detectedEmotion : "neutral",
        // If the model gave no usable number, assume moderate distress and stay gentle.
        distressLevel: Number.isFinite(distress) ? Math.min(10, Math.max(0, Math.round(distress))) : 5,
        mode: MODES.includes(context.mode) ? context.mode : "support",
      },
    };
  } catch {
    return {
      content: CALM_FALLBACK,
      emotionalContext: { detectedEmotion: "calm", distressLevel: 5, mode: "support" },
    };
  }
}

/** Enforces the mode rules and the wording rules from the tone guidelines. */
export function applyRules(reply: Reply): Reply {
  const { distressLevel } = reply.emotionalContext;
  let { mode } = reply.emotionalContext;
  if (distressLevel > SUPPORT_ONLY_ABOVE) mode = "support"; // acute distress: support only
  else if (distressLevel >= TASK_MODE_BELOW && mode === "task") mode = "support"; // task mode only when calmer

  // Keep a capital letter when the replaced word starts a sentence.
  const swap = (word: string) => (match: string) =>
    /^[A-Z]/.test(match) ? word.charAt(0).toUpperCase() + word.slice(1) : word;

  const content = reply.content
    .replace(/\bthe deceased's\b/gi, swap("their"))
    .replace(/\bthe deceased\b/gi, swap("the person you lost"))
    .replace(/\bdeceased\b/gi, swap("late"))
    .replace(/\bbereavement period\b/gi, "hard time") // "this bereavement period" -> "this hard time"
    .replace(/\bI understand how you feel\b/gi, "I can only imagine how you feel");

  return { content, emotionalContext: { ...reply.emotionalContext, mode } };
}
