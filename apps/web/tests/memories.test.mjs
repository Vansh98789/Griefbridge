import assert from "node:assert/strict";
import { test } from "node:test";

import {
  mediaKind,
  memoryText,
  memoryTitle,
  neighbourIndex,
  typeLabel,
  unplayableMessage,
} from "../src/lib/memories.ts";

test("the viewer shows the right kind of file for each memory", () => {
  assert.equal(mediaKind({ type: "photo", fileUrl: "https://x/a.jpg" }), "image");
  assert.equal(mediaKind({ type: "voice_memo", fileUrl: "https://x/a.mp3" }), "audio");
  assert.equal(mediaKind({ type: "video", fileUrl: "https://x/a.mp4" }), "video");
});

test("a memory without a stored file has nothing to play, whatever its type", () => {
  for (const type of ["photo", "voice_memo", "video", "text"]) {
    assert.equal(mediaKind({ type, fileUrl: null }), "none");
    assert.equal(mediaKind({ type, fileUrl: undefined }), "none");
    assert.equal(mediaKind({ type, fileUrl: "" }), "none");
  }
  assert.equal(mediaKind({ type: "text", fileUrl: "https://x/a" }), "none");
});

test("moving through memories wraps around at both ends", () => {
  assert.equal(neighbourIndex(5, 0, 1), 1);
  assert.equal(neighbourIndex(5, 4, 1), 0);
  assert.equal(neighbourIndex(5, 0, -1), 4);
  assert.equal(neighbourIndex(5, 2, -1), 1);
  assert.equal(neighbourIndex(1, 0, 1), 0);
  assert.equal(neighbourIndex(3, 0, -4), 2);
});

test("an empty list never produces a bad index", () => {
  assert.equal(neighbourIndex(0, 0, 1), 0);
  assert.equal(neighbourIndex(0, 3, -1), 0);
});

test("automatic text is labelled as automatic", () => {
  const photo = memoryText({ type: "photo", content: "A man fishing at sunrise." });
  assert.ok(photo.label.includes("written automatically") && photo.label.startsWith("Description"));
  const voice = memoryText({ type: "voice_memo", content: "We went fishing." });
  assert.ok(voice.label.startsWith("Transcript") && voice.label.includes("mistakes"));
  assert.ok(memoryText({ type: "video", content: "Hello" }).label.startsWith("Transcript"));
  assert.equal(memoryText({ type: "text", content: "A note" }).label, "Note");
});

test("blank or missing text gives nothing to show", () => {
  assert.equal(memoryText({ type: "photo", content: null }), null);
  assert.equal(memoryText({ type: "photo", content: "   \n " }), null);
  assert.equal(memoryText({ type: "voice_memo" }), null);
  assert.equal(memoryText({ type: "photo", content: "  trimmed  " }).text, "trimmed");
});

test("titles fall back to the kind of memory", () => {
  assert.equal(memoryTitle({ type: "photo", caption: "Dad at the lake" }), "Dad at the lake");
  assert.equal(memoryTitle({ type: "photo", caption: "  " }), "Photo");
  assert.equal(memoryTitle({ type: "voice_memo", caption: null }), "Voice memo");
  assert.equal(typeLabel("video"), "Video");
  assert.equal(typeLabel("text"), "Note");
});

test("the message for a file that will not play is kind and points to the original", () => {
  for (const kind of ["image", "audio", "video"]) {
    const message = unplayableMessage(kind);
    assert.ok(message.includes("open the original") || message.includes("opening the original"));
    for (const harsh of ["error", "failed", "invalid", "!"]) {
      assert.ok(!message.toLowerCase().includes(harsh), `${message} contains ${harsh}`);
    }
  }
  assert.ok(unplayableMessage("video").includes(".mov"));
  assert.equal(unplayableMessage("none"), "");
});
