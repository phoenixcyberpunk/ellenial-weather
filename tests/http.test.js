const test = require("node:test");
const assert = require("node:assert");
const { getJson } = require("../lib/sources/http");

// Answers in turn from the list; counts the calls.
function fakeFetch(answers) {
  const calls = [];
  global.fetch = async (url) => {
    calls.push(url);
    const a = answers[Math.min(calls.length - 1, answers.length - 1)];
    return { ok: a.status < 400, status: a.status, json: async () => a.body };
  };
  return calls;
}

const realFetch = global.fetch;
test.afterEach(() => { global.fetch = realFetch; });

test("a busy source (503) gets one more try", async () => {
  const calls = fakeFetch([{ status: 503, body: { error: true, reason: "The service is overloaded" } }, { status: 200, body: { ok: 1 } }]);
  assert.deepStrictEqual(await getJson("https://x", { retryDelayMs: 0 }), { ok: 1 });
  assert.strictEqual(calls.length, 2);
});

test("still busy after the retry: the error says why", async () => {
  const calls = fakeFetch([{ status: 503, body: { reason: "The service is overloaded" } }]);
  await assert.rejects(getJson("https://x", { retryDelayMs: 0 }), /HTTP 503: The service is overloaded/);
  assert.strictEqual(calls.length, 2); // never more than one retry
});

test("other errors are not retried", async () => {
  const calls = fakeFetch([{ status: 429, body: { reason: "Too many requests" } }]);
  await assert.rejects(getJson("https://x", { retryDelayMs: 0 }), /HTTP 429/);
  assert.strictEqual(calls.length, 1);
});

test("a good answer is fetched once", async () => {
  const calls = fakeFetch([{ status: 200, body: { a: 1 } }]);
  assert.deepStrictEqual(await getJson("https://x"), { a: 1 });
  assert.strictEqual(calls.length, 1);
});
