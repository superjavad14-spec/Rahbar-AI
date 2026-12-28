import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");
const start = source.indexOf("async function handleTTS(request,env)");
const end = source.indexOf("\n\nexport default", start);
assert.ok(start >= 0 && end > start, "TTS handler must exist");

const reply = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json" }
});

function createHandler({ session = { sub: "user-1" }, active = true, fetchImpl = async () => {
  throw new Error("unexpected_network_request");
} } = {}) {
  const factory = new Function(
    "reply",
    "authReadSession",
    "authSessionIsActive",
    "authHeaders",
    "fetch",
    "SUPABASE_URL",
    source.slice(start, end) + "\nreturn handleTTS;"
  );
  return factory(
    reply,
    async () => session,
    async () => active,
    () => ({ apikey: "test-service-key", Authorization: "Bearer test-service-key" }),
    fetchImpl,
    "https://supabase.test"
  );
}

const env = {
  GEMINI_API_KEY: "test-gemini-key",
  EITAA_BOT_TOKEN: "test-eitaa-token",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-key"
};

function request(text, token = "valid-session-token") {
  return new Request("https://worker.test/api/tts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {})
    },
    body: JSON.stringify({ text, voice: "Kore" })
  });
}

test("TTS handler is routed from /api/tts", () => {
  assert.match(source, /u\.pathname===["']\/api\/tts["']&&request\.method===["']POST["']/);
});

test("TTS rejects an unconfigured service before making network requests", async () => {
  const handler = createHandler();
  const response = await handler(request("متن"), {});
  assert.equal(response.status, 503);
});

test("TTS rejects a request without an Eitaa bearer session", async () => {
  let called = false;
  const handler = createHandler({ fetchImpl: async () => { called = true; } });
  const response = await handler(request("متن", ""), env);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("TTS rejects invalid sessions before calling Gemini", async () => {
  let called = false;
  const handler = createHandler({
    session: null,
    fetchImpl: async () => { called = true; }
  });
  const response = await handler(request("متن"), env);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("TTS rejects a revoked session before calling Gemini", async () => {
  let called = false;
  const handler = createHandler({
    active: false,
    fetchImpl: async () => { called = true; }
  });
  const response = await handler(request("متن"), env);
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("TTS rejects an inactive account and never calls Gemini", async () => {
  let geminiCalled = false;
  const handler = createHandler({
    fetchImpl: async (url) => {
      if (String(url).startsWith("https://supabase.test/")) {
        return new Response(JSON.stringify([{ id: "user-1", is_active: false }]), { status: 200 });
      }
      geminiCalled = true;
      return new Response(JSON.stringify({ candidates: [] }), { status: 200 });
    }
  });
  const response = await handler(request("متن"), env);
  assert.equal(response.status, 403);
  assert.equal(geminiCalled, false);
});

test("TTS rejects text over the character limit", async () => {
  let geminiCalled = false;
  const handler = createHandler({
    fetchImpl: async (url) => {
      if (String(url).startsWith("https://generativelanguage.googleapis.com/")) geminiCalled = true;
      return new Response(JSON.stringify([{ id: "user-1", is_active: true }]), { status: 200 });
    }
  });
  const response = await handler(request("الف".repeat(6501)), env);
  assert.equal(response.status, 413);
  assert.equal(geminiCalled, false);
});

test("TTS sends authenticated Gemini request and returns its WAV audio", async () => {
  const calls = [];
  const handler = createHandler({
    fetchImpl: async (url, options = {}) => {
      calls.push({ url: String(url), options });
      if (String(url).startsWith("https://supabase.test/")) {
        return new Response(JSON.stringify([{ id: "user-1", is_active: true }]), { status: 200 });
      }
      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              inlineData: {
                mimeType: "audio/wav",
                data: btoa("RIFF-test-audio")
              }
            }]
          }
        }]
      }), { status: 200 });
    }
  });

  const response = await handler(request("سلام دنیا"), env);
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.mime_type, "audio/wav");
  assert.equal(data.model, "gemini-3.8-flash-lite-tts");
  assert.equal(data.audio, btoa("RIFF-test-audio"));

  const gemini = calls.find(call => call.url.startsWith("https://generativelanguage.googleapis.com/"));
  assert.ok(gemini, "Gemini API must be called after authentication");
  assert.equal(gemini.options.method, "POST");
  assert.equal(gemini.options.headers["x-goog-api-key"], "test-gemini-key");
  const payload = JSON.parse(gemini.options.body);
  assert.deepEqual(payload.generationConfig.responseModalities, ["AUDIO"]);
  assert.equal(payload.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Kore");
});
