import assert from "node:assert/strict";
import { test } from "node:test";

import { parseTurns, toGeminiHistory } from "../src/lib/gemini.ts";

const turn = (role, content) => ({ role, content });

test("parseTurns rejects anything that is not a non-empty list ending with a user message", () => {
  assert.equal(parseTurns(undefined), null);
  assert.equal(parseTurns("hello"), null);
  assert.equal(parseTurns([]), null);
  assert.equal(parseTurns([turn("assistant", "Hello")]), null);
  assert.equal(parseTurns([turn("user", "   ")]), null);
  assert.equal(parseTurns([{ role: "user" }]), null);
  assert.equal(parseTurns([{ role: "system", content: "x" }]), null);
  assert.equal(parseTurns([null]), null);
});

test("parseTurns accepts the browser's roles, including 'memorial'", () => {
  const turns = parseTurns([turn("memorial", "Hi"), turn("user", "Hello")]);
  assert.deepEqual(turns, [turn("assistant", "Hi"), turn("user", "Hello")]);
});

test("parseTurns keeps only recent turns and trims very long messages", () => {
  const many = Array.from({ length: 50 }, (_, i) => turn(i % 2 === 0 ? "user" : "assistant", `m${i}`));
  many.push(turn("user", "x".repeat(10000)));
  const turns = parseTurns(many);
  assert.equal(turns.length, 30);
  assert.equal(turns[turns.length - 1].content.length, 4000);
});

test("history drops a leading assistant greeting and excludes the final message", () => {
  const history = toGeminiHistory([
    turn("assistant", "Hello, I'm glad you're here."),
    turn("user", "I lost my dad"),
    turn("assistant", "I'm so sorry."),
    turn("user", "thank you"),
  ]);
  assert.deepEqual(history, [
    { role: "user", parts: [{ text: "I lost my dad" }] },
    { role: "model", parts: [{ text: "I'm so sorry." }] },
  ]);
});

test("history is empty when there is nothing before the first user message", () => {
  assert.deepEqual(toGeminiHistory([turn("assistant", "Hello"), turn("user", "Hi")]), []);
  assert.deepEqual(toGeminiHistory([turn("user", "Hi")]), []);
});

test("history merges consecutive turns from the same side so roles alternate", () => {
  const history = toGeminiHistory([
    turn("user", "first"),
    turn("user", "second"),
    turn("assistant", "reply"),
    turn("user", "last"),
  ]);
  assert.deepEqual(history, [
    { role: "user", parts: [{ text: "first\n\nsecond" }] },
    { role: "model", parts: [{ text: "reply" }] },
  ]);
});
