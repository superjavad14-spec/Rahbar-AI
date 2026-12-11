import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");
const model = source.match(/const APINEX_MODEL="([^"]+)";/);
const url = source.match(/const APINEX_CHAT_URL="([^"]+)";/);
assert.ok(model, "APINEX_MODEL must be configured");
assert.ok(url, "APINEX_CHAT_URL must be configured");

const helperStart = source.indexOf("async function callApinexFallback(");
const parserStart = source.indexOf("\nfunction parseModelJson(", helperStart);
const historyStart = source.indexOf("\nfunction historyOf(", parserStart);
assert.ok(helperStart >= 0 && parserStart > helperStart && historyStart > parserStart);
const helperSource = source.slice(helperStart, parserStart);
const parserSource = source.slice(parserStart, historyStart);

function createRuntime(fetchImpl) {
  const factory = new Function(
    "APINEX_MODEL",
    "APINEX_CHAT_URL",
    "fetch",
    helperSource + "\n" + parserSource +
    "\nreturn { callApinexFallback, parseModelJson };"
  );
  return factory(model[1], url[1], fetchImpl);
}

test("calls the documented APInex chat endpoint with the configured free model", async () => {
  let requestUrl = "";
  let requestOptions;
  const runtime = createRuntime(async (input, options) => {
    requestUrl = input;
    requestOptions = options;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "{\"answer\":\"پاسخ\",\"insufficient_evidence\":false,\"evidence\":[],\"follow_up_questions\":[]}" } }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  });

  const content = await runtime.callApinexFallback("system prompt", "user prompt", "test-secret", new AbortController().signal);
  assert.equal(requestUrl, "https://api.apinex.bond/v1/chat/completions");
  assert.equal(requestOptions.method, "POST");
  assert.equal(requestOptions.headers.Authorization, "Bearer test-secret");
  const body = JSON.parse(requestOptions.body);
  assert.equal(body.model, "free/glm-5.3-flash");
  assert.deepEqual(body.messages, [
    { role: "system", content: "system prompt" },
    { role: "user", content: "user prompt" },
  ]);
  assert.equal(body.max_tokens, 2200);
  assert.match(content, /"answer":"پاسخ"/);
});

test("does not make a network request when the APInex key is missing", async () => {
  let called = false;
  const runtime = createRuntime(async () => { called = true; });
  await assert.rejects(
    runtime.callApinexFallback("system", "prompt", "", new AbortController().signal),
    /apinex_key_missing/
  );
  assert.equal(called, false);
});

test("reports the APInex HTTP status without exposing the API key", async () => {
  const runtime = createRuntime(async () => new Response("denied", { status: 429 }));
  await assert.rejects(
    runtime.callApinexFallback("system", "prompt", "test-secret", new AbortController().signal),
    /apinex_http_429/
  );
});

test("rejects a successful HTTP response without message content", async () => {
  const runtime = createRuntime(async () => new Response(JSON.stringify({ choices: [] }), { status: 200 }));
  await assert.rejects(
    runtime.callApinexFallback("system", "prompt", "test-secret", new AbortController().signal),
    /apinex_empty_response/
  );
});

test("accepts content-part arrays from OpenAI-compatible responses", async () => {
  const runtime = createRuntime(async () => new Response(JSON.stringify({
    choices: [{ message: { content: [{ text: "{\"answer\":" }, { text: "\"ok\"}" }] } }]
  }), { status: 200 }));
  const content = await runtime.callApinexFallback("system", "prompt", "test-secret", new AbortController().signal);
  assert.equal(content, "{\"answer\":\"ok\"}");
});

test("parses fenced and surrounded JSON from a fallback model", () => {
  const runtime = createRuntime(async () => new Response("{}", { status: 200 }));
  const fence = "\u0060\u0060\u0060";
  assert.deepEqual(
    runtime.parseModelJson(fence + "json\n{\"answer\":\"ok\"}\n" + fence),
    { answer: "ok" }
  );
  assert.deepEqual(
    runtime.parseModelJson("Result:\n{\"answer\":\"ok\"}\nDone."),
    { answer: "ok" }
  );
});

test("does not silently accept invalid model JSON", () => {
  const runtime = createRuntime(async () => new Response("{}", { status: 200 }));
  assert.throws(() => runtime.parseModelJson("not JSON at all"), SyntaxError);
});
