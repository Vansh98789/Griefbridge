import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildMailto,
  CHECK_NUMBER,
  escapeHtml,
  findPlaceholders,
  letterToHtml,
  MAILTO_SAFE_LENGTH,
  mailtoMayBeTooLong,
} from "../src/lib/letters.ts";

test("placeholders are found once each, in order", () => {
  const text = "Dear [INSTITUTION NAME] team, re [ACCOUNT NUMBER] and [ACCOUNT NUMBER]. [YOUR NAME] [CHECK THIS NUMBER]";
  assert.deepEqual(findPlaceholders(text), ["[INSTITUTION NAME]", "[ACCOUNT NUMBER]", "[YOUR NAME]", "[CHECK THIS NUMBER]"]);
  assert.equal(CHECK_NUMBER, "[CHECK THIS NUMBER]");
});

test("ordinary brackets are not placeholders", () => {
  assert.deepEqual(findPlaceholders("See [lowercase], [1], (PARENTHESES) and [a]."), []);
  assert.deepEqual(findPlaceholders(""), []);
});

test("a placeholder disappears once the user replaces it", () => {
  assert.deepEqual(findPlaceholders("Sincerely, Anna Smith"), []);
});

test("the email link encodes the letter and uses email line breaks", () => {
  const link = buildMailto("Claim for Anna & Sons", "Dear team,\nPlease help: 100% sure?\n[YOUR NAME]");
  assert.ok(link.startsWith("mailto:?subject="));
  assert.ok(link.includes("subject=Claim%20for%20Anna%20%26%20Sons"));
  assert.ok(link.includes("%0D%0A")); // CRLF
  assert.ok(!link.includes("\n") && !link.includes(" "));
  const decoded = decodeURIComponent(link.split("&body=")[1]);
  assert.equal(decoded, "Dear team,\r\nPlease help: 100% sure?\r\n[YOUR NAME]");
});

test("the email link names no recipient", () => {
  assert.ok(buildMailto("s", "b").startsWith("mailto:?"));
});

test("long letters are flagged because email programs may cut the link off", () => {
  assert.equal(mailtoMayBeTooLong("Short", "A short letter."), false);
  assert.equal(mailtoMayBeTooLong("Long", "word ".repeat(600)), true);
  assert.ok(MAILTO_SAFE_LENGTH >= 1000);
});

test("everything placed on the printable page is escaped", () => {
  assert.equal(escapeHtml(`<script>alert("x")</script> & 'q'`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;q&#39;");
  const html = letterToHtml("<b>Sub</b>", "Line one\n<img src=x onerror=alert(1)>\nLine three");
  assert.ok(!html.includes("<img") && !html.includes("<b>Sub"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(html.includes("white-space: pre-wrap")); // line breaks are kept
  assert.ok(html.includes("<title>&lt;b&gt;Sub&lt;/b&gt;</title>"));
});

test("an empty subject still gives a titled page", () => {
  assert.ok(letterToHtml("", "Body").includes("<title>Letter</title>"));
});
