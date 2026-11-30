import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyRules,
  breaksSupportRule,
  CRISIS_DISTRESS_AT,
  GENTLE_SUPPORT_NOTE,
  MEMORIAL_CRISIS_ADDENDUM,
  suggestsSelfHarm,
  supportNoteFor,
  talksAboutTasks,
  URGENT_SUPPORT_NOTE,
  withSupportNote,
} from "../src/lib/companion-rules.ts";

const reply = (distressLevel, content = "I'm here with you.", mode = "support") => ({
  content,
  emotionalContext: { detectedEmotion: "grief", distressLevel, mode },
});

// ---------- noticing the words ----------
test("words that suggest self-harm are noticed", () => {
  for (const text of [
    "I want to die",
    "I wanna die",
    "I'm thinking about killing myself",
    "I don't want to be here anymore",
    "I do not want to live",
    "there's no reason to go on",
    "everyone would be better off without me",
    "I keep wanting to hurt myself",
    "I've been self-harming",
    "I think about suicide",
    "I can't go on",
    "i want to END MY LIFE",
  ]) {
    assert.equal(suggestsSelfHarm(text), true, text);
  }
});

test("ordinary grief and everyday talk are not mistaken for it", () => {
  for (const text of [
    "I miss her so much",
    "I can't sleep and I'm so tired",
    "The funeral home called about the arrangements",
    "He used to say he'd die happy by the lake",
    "I don't want to deal with the paperwork",
    "My dog died last year too",
    "I'm overwhelmed",
    "",
  ]) {
    assert.equal(suggestsSelfHarm(text), false, text);
  }
});

// ---------- which note ----------
test("self-harm words get the urgent note whatever the distress score", () => {
  assert.equal(supportNoteFor("I want to die", 2), URGENT_SUPPORT_NOTE);
  assert.equal(supportNoteFor("I want to die", 10), URGENT_SUPPORT_NOTE);
});

test("very high distress without those words gets the gentle note", () => {
  assert.equal(supportNoteFor("I can't stop crying", CRISIS_DISTRESS_AT), GENTLE_SUPPORT_NOTE);
  assert.equal(supportNoteFor("I can't stop crying", 10), GENTLE_SUPPORT_NOTE);
});

test("lower distress gets no note", () => {
  assert.equal(supportNoteFor("I miss her", CRISIS_DISTRESS_AT - 1), null);
  assert.equal(supportNoteFor("hello", 0), null);
});

// ---------- adding it to a reply ----------
test("the note is added after the reply, which is left as it was", () => {
  const result = withSupportNote(reply(9, "That sounds so heavy."), "I can't stop crying");
  assert.equal(result.content, `That sounds so heavy.\n\n${GENTLE_SUPPORT_NOTE}`);
});

test("words that suggest self-harm raise the distress level and keep support mode, even if the AI rated it low", () => {
  const result = withSupportNote(reply(3, "I'm here.", "task"), "I want to die");
  assert.ok(result.content.endsWith(URGENT_SUPPORT_NOTE));
  assert.equal(result.emotionalContext.distressLevel, CRISIS_DISTRESS_AT);
  assert.equal(result.emotionalContext.mode, "support");
});

test("a higher rating from the AI is kept", () => {
  assert.equal(withSupportNote(reply(10), "I want to die").emotionalContext.distressLevel, 10);
});

test("a reply that needs no note is returned untouched", () => {
  const original = reply(4, "That sounds hard.");
  assert.equal(withSupportNote(original, "I miss her"), original);
});

test("the note is never added twice", () => {
  const once = withSupportNote(reply(9), "I want to die");
  assert.equal(withSupportNote(once, "I want to die").content, once.content);
});

// ---------- the rules still hold ----------
test("the notes follow the tone guidelines", () => {
  for (const note of [URGENT_SUPPORT_NOTE, GENTLE_SUPPORT_NOTE]) {
    assert.ok(!/deceased|bereavement|you should|you need to|I understand how you feel/i.test(note), note);
    assert.ok(!talksAboutTasks(note), "a support note must not sound like paperwork");
    assert.ok(!/\d{3}/.test(note), "no phone numbers: the right ones depend on where someone lives");
  }
});

test("a reply with a support note does not break the no-tasks rule", () => {
  const result = withSupportNote(reply(9), "I want to die");
  assert.equal(breaksSupportRule(result), false);
  assert.equal(applyRules(result).emotionalContext.mode, "support");
});

test("the memorial chat is told not to speak as the person they lost or invite them to join", () => {
  assert.match(MEMORIAL_CRISIS_ADDENDUM, /Do not speak as the person they lost/);
  assert.match(MEMORIAL_CRISIS_ADDENDUM, /do not encourage them to join/);
  assert.match(MEMORIAL_CRISIS_ADDENDUM, /someone they trust/);
});
