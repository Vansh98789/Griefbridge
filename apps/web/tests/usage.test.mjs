import assert from "node:assert/strict";
import { test } from "node:test";
import { checkUsage } from "../src/lib/usage.ts";

const reply = (status, body, headers = {}) => async () =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers });

test("a message is allowed when the API says so", async () => {
  assert.deepEqual(await checkUsage("tok", "chat", reply(200, { allowed: true })), { ok: true });
});

test("the token is sent and the kind is counted", async () => {
  let seen;
  await checkUsage("tok", "chat", async (url, init) => {
    seen = { url, init };
    return new Response("{}", { status: 200 });
  });
  assert.match(seen.url, /\/api\/usage\/consume$/);
  assert.equal(seen.init.method, "POST");
  assert.equal(seen.init.headers.Authorization, "Bearer tok");
  assert.deepEqual(JSON.parse(seen.init.body), { kind: "chat" });
});

test("a reached limit carries the calm message and the wait", async () => {
  const result = await checkUsage(
    "tok",
    "chat",
    reply(429, { detail: "Please wait about 30 seconds and try again." }, { "Retry-After": "30" })
  );
  assert.deepEqual(result, {
    ok: false,
    message: "Please wait about 30 seconds and try again.",
    retryAfterSeconds: 30,
  });
});

test("a limit without a usable message or wait still gets a gentle default", async () => {
  const result = await checkUsage("tok", "chat", reply(429, {}, { "Retry-After": "soon" }));
  assert.equal(result.ok, false);
  assert.match(result.message, /Please wait/);
  assert.equal(result.retryAfterSeconds, 60);
});

test("it fails open when there is no token", async () => {
  let called = false;
  const result = await checkUsage(null, "chat", async () => {
    called = true;
    return new Response("{}");
  });
  assert.deepEqual(result, { ok: true });
  assert.equal(called, false);
});

test("it fails open when the API cannot be reached or times out", async () => {
  const down = async () => {
    throw new TypeError("fetch failed");
  };
  assert.deepEqual(await checkUsage("tok", "chat", down), { ok: true });
});

test("it fails open on server errors and other statuses", async () => {
  for (const status of [401, 404, 500, 503]) {
    assert.deepEqual(await checkUsage("tok", "chat", reply(status, { detail: "x" })), { ok: true });
  }
});
