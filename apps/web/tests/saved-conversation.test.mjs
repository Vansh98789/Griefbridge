import assert from "node:assert/strict";
import { test } from "node:test";
import { exchangePayload, lastEmotion, savedToMessages } from "../src/lib/saved-conversation.ts";

const context = { detectedEmotion: "grief", distressLevel: 7, mode: "support" };

test("saved messages become page messages in the same order", () => {
  const messages = savedToMessages({
    messages: [
      { id: "a", role: "user", content: "I miss her.", timestamp: "2026-11-29T10:00:00", emotionalContext: null },
      { id: "b", role: "assistant", content: "I'm here.", timestamp: "2026-11-29T10:00:01", emotionalContext: context },
    ],
  });
  assert.deepEqual(
    messages.map((m) => [m.id, m.role, m.content]),
    [["a", "user", "I miss her."], ["b", "assistant", "I'm here."]]
  );
  assert.equal(messages[0].emotionalContext, undefined);
  assert.deepEqual(messages[1].emotionalContext, context);
});

test("anything that does not look right is skipped, never trusted", () => {
  const messages = savedToMessages({
    messages: [
      null,
      { role: "system", content: "x" },
      { role: "user", content: "   " },
      { role: "user", content: 5 },
      { role: "assistant", content: "kept", emotionalContext: { detectedEmotion: "rage", distressLevel: 3, mode: "support" } },
      { role: "assistant", content: "also kept", emotionalContext: { detectedEmotion: "calm", distressLevel: 99, mode: "task" } },
    ],
  });
  assert.deepEqual(messages.map((m) => m.content), ["kept", "also kept"]);
  assert.equal(messages[0].emotionalContext, undefined); // an unknown emotion is dropped
  assert.equal(messages[1].emotionalContext.distressLevel, 10); // out-of-range distress is clamped
});

test("nothing comes back when there is nothing saved", () => {
  assert.deepEqual(savedToMessages(null), []);
  assert.deepEqual(savedToMessages(undefined), []);
  assert.deepEqual(savedToMessages({ messages: "nope" }), []);
  assert.deepEqual(savedToMessages({ messages: [] }), []);
});

test("messages without an id or time still get one", () => {
  const [first, second] = savedToMessages({
    messages: [{ role: "user", content: "a" }, { role: "user", content: "b" }],
  });
  assert.notEqual(first.id, second.id);
  assert.ok(!Number.isNaN(Date.parse(first.timestamp)));
});

test("the page shows what the Companion last detected", () => {
  const messages = savedToMessages({
    messages: [
      { role: "assistant", content: "one", emotionalContext: context },
      { role: "user", content: "two" },
      { role: "assistant", content: "three", emotionalContext: { ...context, distressLevel: 2, detectedEmotion: "calm" } },
      { role: "user", content: "four" },
    ],
  });
  assert.equal(lastEmotion(messages).distressLevel, 2);
  assert.equal(lastEmotion([]), null);
  assert.equal(lastEmotion(savedToMessages({ messages: [{ role: "user", content: "x" }] })), null);
});

test("an exchange is saved as the person's message and the Companion's reply", () => {
  const user = { id: "1", role: "user", content: "hello", timestamp: "t" };
  const reply = { id: "2", role: "assistant", content: "hi", timestamp: "t", emotionalContext: context };
  assert.deepEqual(exchangePayload(user, reply), {
    messages: [
      { role: "user", content: "hello" },
      { role: "assistant", content: "hi", emotionalContext: context },
    ],
  });
});

test("a reply without detected emotion is saved without it", () => {
  const payload = exchangePayload(
    { id: "1", role: "user", content: "a", timestamp: "t" },
    { id: "2", role: "assistant", content: "b", timestamp: "t" }
  );
  assert.ok(!("emotionalContext" in payload.messages[1]));
});
