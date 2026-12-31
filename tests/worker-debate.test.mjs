import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");
const start = source.indexOf("async function handleDebate(request, env)");
const end = source.indexOf("\nexport default", start);
assert.ok(start >= 0 && end > start, "debate handler must exist");
const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json" }
});
let groqFallback = async () => { throw new Error("mock Groq fallback unavailable"); };
const handleDebate = new Function("reply", "MODEL", "callGroqFallback", source.slice(start, end) + "\nreturn handleDebate;")(reply, "gemini-3.1-flash-lite", (...args) => groqFallback(...args));
const request = body => new Request("https://worker.test/api/debate/respond", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body)
});

test("debate endpoint rejects missing model configuration", async () => {
  const response = await handleDebate(request({ topic: "آموزش" }), {});
  assert.equal(response.status, 503);
});

test("debate endpoint validates topic before calling a model provider", async () => {
  const response = await handleDebate(request({ task: "respond", topic: "  " }), {
    GEMINI_API_KEY: "test-key"
  });
  assert.equal(response.status, 400);
});

test("interactive debate requires a user turn", async () => {
  const response = await handleDebate(request({
    task: "respond", mode: "interactive", topic: "آموزش", userMessage: ""
  }), { GEMINI_API_KEY: "test-key" });
  assert.equal(response.status, 400);
});

test("report generation requires a transcript", async () => {
  const response = await handleDebate(request({
    task: "report", mode: "auto", topic: "آموزش", transcript: ""
  }), { GEMINI_API_KEY: "test-key" });
  assert.equal(response.status, 400);
});

test("debate handler does not call the RAG retrieval pipeline", () => {
  const handler = source.slice(start, end);
  assert.doesNotMatch(handler, /getDocs\(|getKhameneiDocs\(|search\(/);
  assert.match(source, /u\.pathname===\"\/api\/debate\/respond\"/);
});


test("debate endpoint maps its own provider deadline to HTTP 504", async () => {
  const originalFetch = globalThis.fetch;
  const originalTimeout = AbortSignal.timeout;
  globalThis.fetch = async (_url, init = {}) => {
    if (init.signal?.aborted) throw init.signal.reason || new DOMException("Aborted", "AbortError");
    return new Promise((_, reject) => {
      init.signal.addEventListener("abort", () => {
        reject(init.signal.reason || new DOMException("Aborted", "AbortError"));
      }, { once: true });
    });
  };
  AbortSignal.timeout = () => {
    const controller = new AbortController();
    controller.abort(new DOMException("Timed out", "TimeoutError"));
    return controller.signal;
  };
  try {
    const response = await handleDebate(request({
      task: "respond", mode: "interactive", topic: "آموزش", userMessage: "ادامه بده"
    }), { GEMINI_API_KEY: "test-key" });
    assert.equal(response.status, 504);
    const body = await response.json();
    assert.match(body.error, /زمان پاسخ‌گویی/);
  } finally {
    globalThis.fetch = originalFetch;
    AbortSignal.timeout = originalTimeout;
  }
});


test("debate endpoint maps a deadline expiring during Groq fallback to HTTP 504", async () => {
  const originalFetch = globalThis.fetch;
  const originalTimeout = AbortSignal.timeout;
  const originalGroqFallback = groqFallback;
  let deadlineController;
  AbortSignal.timeout = () => {
    deadlineController = new AbortController();
    return deadlineController.signal;
  };
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: "temporary provider error" } }), {
    status: 503, headers: { "Content-Type": "application/json" }
  });
  groqFallback = async () => {
    deadlineController.abort(new DOMException("Timed out", "TimeoutError"));
    throw new DOMException("Timed out", "TimeoutError");
  };
  try {
    const response = await handleDebate(request({
      task: "respond", mode: "interactive", topic: "آموزش", userMessage: "ادامه بده"
    }), { GEMINI_API_KEY: "test-key", groq_API: "test-key" });
    assert.equal(response.status, 504);
  } finally {
    globalThis.fetch = originalFetch;
    AbortSignal.timeout = originalTimeout;
    groqFallback = originalGroqFallback;
  }
});
