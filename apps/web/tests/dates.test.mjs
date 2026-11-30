import assert from "node:assert/strict";
import { test } from "node:test";

import {
  daysBetween,
  describeDue,
  DUE_SOON_DAYS,
  friendlyDate,
  localDateString,
  needsAttention,
} from "../src/lib/dates.ts";

const TODAY = "2026-10-10";
const task = (overrides = {}) => ({ dueDate: "2026-10-15", dueSource: "suggested", completed: false, ...overrides });

test("localDateString uses the local calendar date with zero padding", () => {
  assert.equal(localDateString(new Date(2026, 0, 5)), "2026-01-05");
  assert.equal(localDateString(new Date(2026, 11, 31)), "2026-12-31");
});

test("daysBetween counts calendar days, including across months, years and leap days", () => {
  assert.equal(daysBetween("2026-10-10", "2026-10-10"), 0);
  assert.equal(daysBetween("2026-10-10", "2026-10-15"), 5);
  assert.equal(daysBetween("2026-10-10", "2026-10-05"), -5);
  assert.equal(daysBetween("2026-12-30", "2027-01-02"), 3);
  assert.equal(daysBetween("2028-02-28", "2028-03-01"), 2); // 2028 is a leap year
});

test("friendlyDate", () => {
  assert.equal(friendlyDate("2026-10-09"), "Oct 9");
  assert.equal(friendlyDate("2027-01-31"), "Jan 31");
});

test("a task without a date says nothing", () => {
  assert.deepEqual(describeDue({ dueDate: null, completed: false }, TODAY), { text: null, tone: "none" });
  assert.deepEqual(describeDue({ completed: false }, TODAY), { text: null, tone: "none" });
});

test("suggested dates are worded as gentle aims", () => {
  assert.deepEqual(describeDue(task({ dueDate: "2026-10-15" }), TODAY), { text: "Aim for Oct 15 (in 5 days)", tone: "soon" });
  assert.equal(describeDue(task({ dueDate: "2026-10-10" }), TODAY).text, "Aim for Oct 10 (today)");
  assert.equal(describeDue(task({ dueDate: "2026-10-11" }), TODAY).text, "Aim for Oct 11 (tomorrow)");
  assert.deepEqual(describeDue(task({ dueDate: "2026-12-01" }), TODAY), { text: "Aim for Dec 1 (in 52 days)", tone: "normal" });
  assert.equal(describeDue(task({ dueDate: "2027-10-10" }), TODAY).text, "Aim for Oct 10"); // far off: no countdown
});

test("the wording shows where a date came from", () => {
  assert.equal(describeDue(task({ dueSource: "document" }), TODAY).text, "Deadline in your document: Oct 15 (in 5 days)");
  assert.equal(describeDue(task({ dueSource: "manual" }), TODAY).text, "Your date: Oct 15 (in 5 days)");
});

test("a date that has passed is mentioned calmly, without alarm words", () => {
  for (const source of ["suggested", "document", "manual"]) {
    const info = describeDue(task({ dueDate: "2026-10-05", dueSource: source }), TODAY);
    assert.equal(info.tone, "past");
    assert.ok(info.text.includes("Oct 5") && info.text.includes("has passed"));
    for (const harsh of ["overdue", "late", "urgent", "missed", "!"]) {
      assert.ok(!info.text.toLowerCase().includes(harsh), `${info.text} contains ${harsh}`);
    }
  }
});

test("a finished task stays quiet", () => {
  assert.deepEqual(describeDue(task({ completed: true, dueDate: "2026-10-05" }), TODAY), { text: "Aimed for Oct 5", tone: "none" });
});

test("the 'due soon' window is a week and matches the server", () => {
  assert.equal(DUE_SOON_DAYS, 7);
  assert.equal(describeDue(task({ dueDate: "2026-10-17" }), TODAY).tone, "soon");
  assert.equal(describeDue(task({ dueDate: "2026-10-18" }), TODAY).tone, "normal");
});

test("needsAttention covers past and next-week dates for open tasks only", () => {
  assert.equal(needsAttention(task({ dueDate: "2026-10-01" }), TODAY), true);
  assert.equal(needsAttention(task({ dueDate: "2026-10-17" }), TODAY), true);
  assert.equal(needsAttention(task({ dueDate: "2026-10-18" }), TODAY), false);
  assert.equal(needsAttention(task({ dueDate: null }), TODAY), false);
  assert.equal(needsAttention(task({ dueDate: "2026-10-01", completed: true }), TODAY), false);
});
