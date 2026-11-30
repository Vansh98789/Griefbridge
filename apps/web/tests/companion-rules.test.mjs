import assert from "node:assert/strict";
import { test } from "node:test";

import {
  applyRules,
  breaksSupportRule,
  CALM_FALLBACK,
  parseReply,
  talksAboutTasks,
} from "../src/lib/companion-rules.ts";

const reply = (content, distressLevel, mode = "support", detectedEmotion = "grief") => ({
  content,
  emotionalContext: { detectedEmotion, distressLevel, mode },
});
const json = (data) => JSON.stringify(data);

test("parseReply reads valid JSON, including inside code fences", () => {
  const raw = "```json\n" + json(reply("I'm so sorry.", 8)) + "\n```";
  const parsed = parseReply(raw);
  assert.equal(parsed.content, "I'm so sorry.");
  assert.equal(parsed.emotionalContext.distressLevel, 8);
});

test("parseReply falls back to a calm message for broken or empty output", () => {
  for (const raw of ["not json", "{}", json({ content: "   " }), ""]) {
    const parsed = parseReply(raw);
    assert.equal(parsed.content, CALM_FALLBACK);
    assert.equal(parsed.emotionalContext.mode, "support");
  }
});

test("parseReply clamps distress to 0-10 and defaults unusable values to gentle moderate", () => {
  assert.equal(parseReply(json(reply("hi", 42))).emotionalContext.distressLevel, 10);
  assert.equal(parseReply(json(reply("hi", -3))).emotionalContext.distressLevel, 0);
  assert.equal(parseReply(json(reply("hi", 6.6))).emotionalContext.distressLevel, 7);
  assert.equal(parseReply(json(reply("hi", "very high"))).emotionalContext.distressLevel, 5);
});

test("parseReply replaces unknown emotions and modes with safe values", () => {
  const parsed = parseReply(json(reply("hi", 4, "dance", "ecstatic")));
  assert.equal(parsed.emotionalContext.detectedEmotion, "neutral");
  assert.equal(parsed.emotionalContext.mode, "support");
});

test("applyRules forces support mode above distress 6, whatever the model said", () => {
  assert.equal(applyRules(reply("hi", 7, "task")).emotionalContext.mode, "support");
  assert.equal(applyRules(reply("hi", 9, "memory")).emotionalContext.mode, "support");
});

test("task mode is only kept when distress is below 3", () => {
  assert.equal(applyRules(reply("hi", 2, "task")).emotionalContext.mode, "task");
  assert.equal(applyRules(reply("hi", 3, "task")).emotionalContext.mode, "support");
  assert.equal(applyRules(reply("hi", 5, "task")).emotionalContext.mode, "support");
  assert.equal(applyRules(reply("hi", 4, "memory")).emotionalContext.mode, "memory");
});

test("clinical wording is replaced with gentler words", () => {
  const out = applyRules(
    reply("The deceased's wishes matter. Your deceased husband loved you. I understand how you feel during this bereavement period.", 5)
  ).content;
  assert.ok(!/deceased/i.test(out));
  assert.ok(!/bereavement period/i.test(out));
  assert.ok(out.includes("Their wishes matter."), out); // capital kept at the start of a sentence
  assert.ok(out.includes("Your late husband"), out);
  assert.ok(out.includes("I can only imagine how you feel during this hard time."), out);
});

test("mid-sentence replacements stay lowercase", () => {
  const out = applyRules(reply("Please remember the deceased fondly, and the deceased's laugh.", 5)).content;
  assert.equal(out, "Please remember the person you lost fondly, and their laugh.");
});

test("the support-only rule catches task talk only at high distress", () => {
  const tasky = "When you can, you will need to file for probate and contact the lawyer.";
  assert.ok(talksAboutTasks(tasky));
  assert.equal(breaksSupportRule(reply(tasky, 8)), true);
  assert.equal(breaksSupportRule(reply(tasky, 6)), false);
  assert.equal(breaksSupportRule(reply("I'm here. Take all the time you need.", 9)), false);
});

test("gentle phrases are not mistaken for task talk", () => {
  assert.equal(talksAboutTasks("Grief takes many forms, and all of them are welcome here."), false);
  assert.equal(breaksSupportRule(reply("Grief takes many forms. I'm here with you.", 9)), false);
});
