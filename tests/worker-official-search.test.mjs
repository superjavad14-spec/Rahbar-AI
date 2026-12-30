import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");
const helperStart = source.indexOf("function officialSearchQueries(question) {");
const discoveryStart = source.indexOf("async function discoverKhameneiUrls(question) {");
const discoveryEnd = source.indexOf("\nfunction extractOfficialDiv", discoveryStart);
const supportStart = source.indexOf("const STOP=");
const supportEnd = source.indexOf("\nfunction dateOf", supportStart);
assert.ok(helperStart >= 0 && discoveryStart > helperStart && discoveryEnd > discoveryStart);
assert.ok(supportStart >= 0 && supportEnd > supportStart);
const helperSource = source.slice(helperStart, discoveryStart);
const discoverySource = source.slice(discoveryStart, discoveryEnd);
const supportSource = source.slice(supportStart, supportEnd);

function makeDiscovery(fetchImpl, initialCookie = "") {
  const body = [
    "let martyrSiteCookieHeader = initialCookie || '';",
    supportSource,
    helperSource,
    discoverySource,
    "return { discoverKhameneiUrls, officialSearchQueries, getCookieHeader: () => martyrSiteCookieHeader };"
  ].join("\n");
  const factory = new Function(
    "officialKhameneiUrl",
    "extractOfficialSearchUrls",
    "fetch",
    "AbortSignal",
    "console",
    "initialCookie",
    body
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

test("official search expands concept wording for the martyr assistant", () => {
  const runtime = makeDiscovery(async () => new Response("empty", { status: 200 }));
  const queries = runtime.officialSearchQueries("نظر رهبر درباره وفاق ملی چیست؟");
  assert.ok(queries.length >= 3);
  assert.ok(queries.some((query) => /وحدت ملی/.test(query)));
  assert.ok(queries.some((query) => /همدلی مسئولان/.test(query)));
  assert.ok(queries.every((query) => query.length <= 220));
  assert.ok(queries.length <= 4);
});

test("official search corrects a unique one-character typo in a known concept", () => {
  const runtime = makeDiscovery(async () => new Response("empty", { status: 200 }));
  const queries = runtime.officialSearchQueries("نظز رهبر");
  assert.ok(queries.some((query) => /نظر/.test(query)));
});

test("searches the exact wording first and expands only when fewer than eight pages are found", async () => {
  const requested = [];
  let active = 0;
  let maximumActive = 0;
  const fetchMock = async (url) => {
    requested.push(String(url));
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    await new Promise((resolve) => setTimeout(resolve, 10));
    active -= 1;
    const speech = String(url).includes("/service=2,");
    return new Response(speech ? "speech-hit" : "message-hit", {
      status: 200,
      headers: { "set-cookie": speech ? "speech_session=one; Path=/" : "message_session=two; Path=/" },
    });
  };

  const runtime = makeDiscovery(fetchMock);
  const result = await runtime.discoverKhameneiUrls("نظر کلی");
  assert.equal(result.complete, true);
  assert.equal(result.query_count, 3);
  assert.equal(maximumActive, 4, "expanded queries should run concurrently across both official categories");
  assert.ok(decodeURIComponent(requested[0]).includes("/search/نظر+کلی/"), "the original wording is searched first");
  assert.deepEqual(result.urls, [
    "https://farsi.khamenei.ir/speech-content/100",
    "https://farsi.khamenei.ir/message-content/200",
  ]);
  assert.match(runtime.getCookieHeader(), /speech_session=one/);
  assert.match(runtime.getCookieHeader(), /message_session=two/);
});

test("keeps results from successful categories when another category fails", async () => {
  const fetchMock = async (url) => {
    if (String(url).includes("/service=2,")) return new Response("unavailable", { status: 503 });
    return new Response("message-hit", { status: 200 });
  };
  const runtime = makeDiscovery(fetchMock);
  const result = await runtime.discoverKhameneiUrls("نظر کلی");
  assert.equal(result.complete, false);
  assert.deepEqual(result.urls, ["https://farsi.khamenei.ir/message-content/200"]);
});

test("does not replace a fresh cookie with a stale value from another concurrent search", async () => {
  const fetchMock = async (url) => {
    if (String(url).includes("/service=2,")) {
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

test("bounds the official multi-query discovery operation and each HTTP request", () => {
  const functionSource = source.slice(discoveryStart, discoveryEnd);
  assert.match(functionSource, /AbortSignal\.timeout\(16000\)/);
  assert.match(functionSource, /AbortSignal\.timeout\(4500\)/);
  assert.match(functionSource, /AbortSignal\.any\(\[deadlineSignal,/);
  assert.match(functionSource, /found\.size < 8/);
});

test("encodes reserved URL delimiters in official search terms", () => {
  const functionSource = source.slice(discoveryStart, discoveryEnd);
  assert.match(functionSource, /encodeURIComponent\\(value\\)/);
  assert.doesNotMatch(functionSource, /encodeURI\\(value\\)/);
});

test("keeps all official search targets on the official khamenei.ir domain", () => {
  const functionSource = source.slice(discoveryStart, discoveryEnd);
  assert.match(functionSource, /https:\/\/farsi\.khamenei\.ir/);
  assert.match(functionSource, /officialKhameneiUrl/);
  assert.doesNotMatch(functionSource, /https:\/\/(?:www\.)?google\.com|bing\.com|duckduckgo\.com/);
});
