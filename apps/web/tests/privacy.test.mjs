import assert from "node:assert/strict";
import { test } from "node:test";

import {
  canConfirmDelete,
  dataRecipients,
  DELETE_WORD,
  exportFileName,
  geminiTier,
  SHARED_ON_PURPOSE,
  WHAT_THE_AI_DOES_NOT_GET,
} from "../src/lib/privacy.ts";

test("the Gemini plan defaults to the cautious free setting", () => {
  assert.equal(geminiTier(undefined), "free");
  assert.equal(geminiTier(""), "free");
  assert.equal(geminiTier("anything else"), "free");
  assert.equal(geminiTier("PAID"), "paid");
  assert.equal(geminiTier(" paid "), "paid");
});

test("on the free plan the page says plainly what Google's terms allow", () => {
  const gemini = dataRecipients("free").find((r) => r.id === "gemini");
  assert.ok(gemini.note.includes("free plan"));
  assert.ok(gemini.note.includes("improve Google's products"));
  assert.ok(gemini.note.includes("may read it"));
});

test("on the paid plan the page does not repeat the free-plan warning", () => {
  const gemini = dataRecipients("paid").find((r) => r.id === "gemini");
  assert.ok(gemini.note.includes("paid plan"));
  assert.ok(!gemini.note.includes("may read it"));
  assert.ok(gemini.note.includes("isn't used to improve"));
});

test("every service that receives something says what, and the AI services are all listed", () => {
  for (const tier of ["free", "paid"]) {
    const recipients = dataRecipients(tier);
    assert.deepEqual(recipients.map((r) => r.id), ["gemini", "groq", "clerk", "database", "files"]);
    for (const r of recipients) {
      assert.ok(r.name && r.note, `${r.id} needs a name and a note`);
      assert.ok(r.sees.length > 0 && r.sees.every((line) => line.trim().length > 10), `${r.id} must say what it sees`);
    }
  }
});

test("the page makes no promise it cannot keep", () => {
  const everything = [
    ...dataRecipients("free").flatMap((r) => [r.name, r.note, ...r.sees]),
    ...dataRecipients("paid").flatMap((r) => [r.note]),
    ...WHAT_THE_AI_DOES_NOT_GET,
    SHARED_ON_PURPOSE,
  ].join(" ").toLowerCase();
  for (const promise of ["never share", "we never", "guarantee", "100%", "fully encrypted", "military", "unhackable", "completely safe"]) {
    assert.ok(!everything.includes(promise), `the copy must not say "${promise}"`);
  }
});

test("what is kept from the AI matches what the code really does", () => {
  const held = WHAT_THE_AI_DOES_NOT_GET.join(" ");
  assert.ok(held.includes("date your loved one passed is never sent"));
  assert.ok(held.includes("filled in afterwards"));
  // The name and relationship ARE shared with the companion; the page must say so openly.
  assert.ok(SHARED_ON_PURPOSE.includes("shared with the Companion and the memorial chat"));
});

test("removing everything needs the exact word, and the page and server agree on it", () => {
  assert.equal(DELETE_WORD, "DELETE");
  assert.equal(canConfirmDelete("DELETE"), true);
  assert.equal(canConfirmDelete("  DELETE  "), true);
  for (const wrong of ["delete", "Delete", "DELET", "DELETE ME", "", "remove"]) {
    assert.equal(canConfirmDelete(wrong), false, wrong);
  }
});

test("the download is named with the user's own local date", () => {
  assert.equal(exportFileName(new Date(2026, 0, 5)), "griefbridge-export-2026-01-05.json");
  assert.equal(exportFileName(new Date(2026, 11, 31)), "griefbridge-export-2026-12-31.json");
});
