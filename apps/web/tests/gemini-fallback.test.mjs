import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_FALLBACK_MODELS,
  geminiModels,
  isRetryableModelError,
  withModelFallback,
} from "../src/lib/gemini.ts";

const apiError = (status, message = `got status ${status}`) => Object.assign(new Error(message), { status });
const quiet = async (fn) => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    return await fn();
  } finally {
    console.warn = warn;
  }
};

// ---------- which models ----------
test("the main model comes first, then the default fallbacks", () => {
  assert.deepEqual(geminiModels({ GEMINI_MODEL: "main-model" }), ["main-model", ...DEFAULT_FALLBACK_MODELS]);
});

test("the fallbacks can be set, and each model is listed once", () => {
  assert.deepEqual(
    geminiModels({ GEMINI_MODEL: "a", GEMINI_FALLBACK_MODELS: " b , a,, c " }),
    ["a", "b", "c"]
  );
});

test("an empty fallback setting means no fallbacks", () => {
  assert.deepEqual(geminiModels({ GEMINI_MODEL: "a", GEMINI_FALLBACK_MODELS: "" }), ["a"]);
});

test("a blank main model falls back to the built-in default", () => {
  assert.equal(geminiModels({ GEMINI_MODEL: "  " })[0], "gemini-3.8-flash");
});

// ---------- which errors move on ----------
test("overload, quota, server errors and unknown models move on to the next model", () => {
  for (const status of [404, 429, 500, 502, 503, 504]) {
    assert.equal(isRetryableModelError(apiError(status)), true, String(status));
  }
  assert.equal(isRetryableModelError(new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}')), true);
  assert.equal(isRetryableModelError(new Error("This model is currently experiencing high demand")), true);
});

test("a bad request or a bad key does not, because every model would fail the same way", () => {
  for (const status of [400, 401, 403]) {
    assert.equal(isRetryableModelError(apiError(status, "bad request")), false, String(status));
  }
  assert.equal(isRetryableModelError(new TypeError("cannot read x")), false);
});

// ---------- trying them ----------
test("the first model that answers is used", async () => {
  const tried = [];
  const reply = await quiet(() =>
    withModelFallback(async (model) => {
      tried.push(model);
      if (model === "busy") throw apiError(503);
      return `answer from ${model}`;
    }, ["busy", "spare", "unused"])
  );
  assert.equal(reply, "answer from spare");
  assert.deepEqual(tried, ["busy", "spare"]);
});

test("the main model is used alone when it answers", async () => {
  const tried = [];
  await withModelFallback(async (model) => {
    tried.push(model);
    return "ok";
  }, ["main", "spare"]);
  assert.deepEqual(tried, ["main"]);
});

test("an error that another model would not fix is thrown straight away", async () => {
  const tried = [];
  await assert.rejects(
    withModelFallback(async (model) => {
      tried.push(model);
      throw apiError(400, "bad request");
    }, ["main", "spare"]),
    /bad request/
  );
  assert.deepEqual(tried, ["main"]);
});

test("when every model is busy, the last error is thrown", async () => {
  await assert.rejects(
    quiet(() =>
      withModelFallback(async (model) => {
        throw apiError(503, `${model} busy`);
      }, ["main", "spare"])
    ),
    /spare busy/
  );
});
