import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");
const start = source.indexOf("async function discoverKhameneiUrls(question) {");
const end = source.indexOf("\nfunction extractOfficialDiv", start);
assert.ok(start >= 0 && end > start, "discoverKhameneiUrls must exist in the Worker source");
const functionSource = source.slice(start, end);

function makeDiscovery(fetchImpl, initialCookie = "") {
  const factory = new Function(
    "officialKhameneiUrl",
    "extractOfficialSearchUrls",
    "fetch",
    "AbortSignal",
    "console",
    "initialCookie",
    "let martyrSiteCookieHeader = initialCookie || \"\";\n" +
      functionSource +
      "\nreturn { discoverKhameneiUrls, getCookieHeader: () => martyrSiteCookieHeader };"
  );
  const officialUrl = (value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && url.hostname === "farsi.khamenei.ir" ? url.href : "";
    } catch {
      return "";
    }
  };
  const extract = (html) => {
    if (html.includes("speech-hit")) return ["https://farsi.khamenei.ir/speech-content/100"];
    if (html.includes("message-hit")) return ["https://farsi.khamenei.ir/message-content/200"];
    return [];
  };
  return factory(officialUrl, extract, fetchImpl, AbortSignal, { warn() {} }, initialCookie);
}

test("searches the two official categories concurrently and merges their cookies", async () => {
  let active = 0;
  let maximumActive = 0;
  const fetchMock = async (url) => {
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    await new Promise((resolve) => setTimeout(resolve, 15));
    active -= 1;
    const speech = url.includes("/service=2,");
    return new Response(speech ? "speech-hit" : "message-hit", {
      status: 200,
      headers: { "set-cookie": speech ? "speech_session=one; Path=/" : "message_session=two; Path=/" },
    });
  };

  const runtime = makeDiscovery(fetchMock);
  const result = await runtime.discoverKhameneiUrls("نظر کلی");
  assert.equal(maximumActive, 2, "both category requests should overlap");
  assert.equal(result.complete, true);
  assert.deepEqual(result.urls, [
    "https://farsi.khamenei.ir/speech-content/100",
    "https://farsi.khamenei.ir/message-content/200",
  ]);
  assert.match(runtime.getCookieHeader(), /speech_session=one/);
  assert.match(runtime.getCookieHeader(), /message_session=two/);
});

test("keeps results from the successful category when the other category fails", async () => {
  const fetchMock = async (url) => {
    if (url.includes("/service=2,")) return new Response("unavailable", { status: 503 });
    return new Response("message-hit", { status: 200 });
  };
  const runtime = makeDiscovery(fetchMock);
  const result = await runtime.discoverKhameneiUrls("نظر کلی");
  assert.equal(result.complete, false);
  assert.deepEqual(result.urls, ["https://farsi.khamenei.ir/message-content/200"]);
});

test("does not replace a fresh cookie with a stale value from the other search", async () => {
  const fetchMock = async (url) => {
    if (url.includes("/service=2,")) {
      return new Response("speech-hit", {
        status: 200,
        headers: { "set-cookie": "session=fresh; Path=/" },
      });
    }
    return new Response("message-hit", { status: 200 });
  };
  const runtime = makeDiscovery(fetchMock, "session=stale");
  await runtime.discoverKhameneiUrls("نظر کلی");
  assert.equal(runtime.getCookieHeader(), "session=fresh");
});

test("fails explicitly when both official categories fail", async () => {
  const runtime = makeDiscovery(async () => new Response("unavailable", { status: 503 }));
  await assert.rejects(
    runtime.discoverKhameneiUrls("نظر کلی"),
    /official_search_all_categories_failed/
  );
});

test("caps the whole chat operation and both Gemini attempts at 50 seconds", () => {
  assert.match(source, /var chatDeadline=AbortSignal\.timeout\(50000\);/);
  const boundedCalls = [...source.matchAll(/signal:AbortSignal\.any\(\[request\.signal,chatDeadline,AbortSignal\.timeout\(55000\)\]\)/g)];
  assert.equal(boundedCalls.length, 2, "both the first Gemini call and its retry must share the chat deadline");
  assert.match(source, /timedOut\?504:502/);
});

test("does not start or continue a Gemini retry after the chat deadline", () => {
  assert.match(source, /!request\.signal\.aborted&&!chatDeadline\.aborted\)\{/);
  assert.match(source, /if\(chatDeadline\.aborted&&!request\.signal\.aborted\)throw Error\("chat_deadline_exceeded"\);/);
});

test("bounds each request and the total discovery operation", () => {
  assert.match(functionSource, /AbortSignal\.timeout\(11000\)/);
  assert.match(functionSource, /AbortSignal\.timeout\(3500\)/);
  assert.match(functionSource, /AbortSignal\.any\(\[deadlineSignal,/);
});
