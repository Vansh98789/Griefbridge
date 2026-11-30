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

// ---------- crisis support ----------
// The wording below is generic on purpose: it names no phone numbers, because the right ones depend
// on where a person lives. Change the two notes here (and nowhere else) to adjust what is said.

/** Language that suggests someone may be thinking about harming themselves. Checked in code, so it
 * does not depend on the AI rating the message correctly. A false alarm only adds a kind note. */
const SELF_HARM_TALK =
  /\b(kill(ing)? myself|end(ing)? (my life|it all)|suicid\w*|want(ed)? to die|wanna die|(don'?t|do not|didn'?t) want to (be here|live|exist|go on)|no reason to (live|go on)|better off without me|hurt(ing)? myself|harm(ing)? myself|self[- ]?harm\w*|can'?t go on)\b/i;

/** At or above this distress level, a gentle pointer to real support is added to the reply. */
export const CRISIS_DISTRESS_AT = 9;

/** Added when someone's words suggest they may harm themselves. */
export const URGENT_SUPPORT_NOTE =
  "If you're thinking about hurting yourself, or you don't feel safe right now, please reach out to someone you trust, or to a local crisis line or emergency services, right away. You deserve support, and you don't have to carry this alone.";

/** Added when distress is very high but nothing suggests self-harm. */
export const GENTLE_SUPPORT_NOTE =
  "If this feels like too much right now, please consider reaching out to someone you trust, or a local support line. You don't have to carry it alone.";

export function suggestsSelfHarm(text: string): boolean {
  return SELF_HARM_TALK.test(text);
}

/** Which note, if any, a message and reply call for. */
export function supportNoteFor(userText: string, distressLevel: number): string | null {
  if (suggestsSelfHarm(userText)) return URGENT_SUPPORT_NOTE;
  if (distressLevel >= CRISIS_DISTRESS_AT) return GENTLE_SUPPORT_NOTE;
  return null;
}

/** Adds the right support note to a Companion reply, once. Never removes or changes what it said. */
export function withSupportNote(reply: Reply, userText: string): Reply {
  // Words that suggest self-harm count as the highest distress, whatever the AI rated.
  const note = supportNoteFor(userText, reply.emotionalContext.distressLevel);
  if (!note || reply.content.includes(note)) return reply;
  const distressLevel = suggestsSelfHarm(userText)
    ? Math.max(reply.emotionalContext.distressLevel, CRISIS_DISTRESS_AT)
    : reply.emotionalContext.distressLevel;
  return {
    content: `${reply.content}\n\n${note}`,
    emotionalContext: { ...reply.emotionalContext, distressLevel, mode: "support" },
  };
}

/** Added to the memorial chat's instructions when someone's words suggest they may harm themselves. */
export const MEMORIAL_CRISIS_ADDENDUM = `
This person may be in real distress. Do not speak as the person they lost, and do not encourage them to join or be with that person. Stay warm and brief, tell them they matter, and gently encourage them to reach out to someone they trust right now.`;
