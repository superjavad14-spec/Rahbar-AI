import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");

test("leader-martyr system prompt combines already-built strings without calling join on a string", () => {
  const match = source.match(/var systemPrompt=([^;]+);/);
  assert.ok(match, "system prompt construction must exist");
  const buildPrompt = new Function("isMartyr", "isEmam", "isNahj", "RULES", "MARTYR_RULES", "EMAM_RULES", "NAHJ_RULES", "return " + match[1] + ";");
  assert.equal(buildPrompt(false, false, false, "base rules", "martyr rules", "emam rules", "nahj rules"), "base rules");
  assert.equal(buildPrompt(true, false, false, "base rules", "martyr rules", "emam rules", "nahj rules"), "base rules\nmartyr rules");
  assert.equal(buildPrompt(false, true, false, "base rules", "martyr rules", "emam rules", "nahj rules"), "base rules\nemam rules");
  assert.equal(buildPrompt(false, false, true, "base rules", "martyr rules", "emam rules", "nahj rules"), "base rules\nnahj rules");
});

const pageStart = source.indexOf("async function fetchOfficialKhameneiPage(");
const pageEnd = source.indexOf("\nasync function getKhameneiDocs(", pageStart);
assert.ok(pageStart >= 0 && pageEnd > pageStart, "official page fetch helper must exist");
const pageSource = source.slice(pageStart, pageEnd);

function createPageFetcher(fetchImpl) {
  const prelude = `
let martyrSiteCookieHeader = "";
function officialKhameneiUrl(value) {
  try {
    const url = new URL(String(value || ""));
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && (host === "khamenei.ir" || host.endsWith(".khamenei.ir")) ? url.href : "";
  } catch { return ""; }
}
function officialPageText() {
  return { title:"صفحه رسمی آزمایشی", text:"متن معتبر صفحه رسمی ".repeat(30) };
}
function dateOf() { return 14000101; }
${pageSource}
return fetchOfficialKhameneiPage;
`;
  return new Function("fetch", "AbortSignal", "console", prelude)(
    fetchImpl,
    AbortSignal,
    { warn() {} }
  );
}

test("official page fetch retries once after a timeout and then returns the page", async () => {
  let calls = 0;
  const fetcher = createPageFetcher(async () => {
    calls += 1;
    if (calls === 1) throw new DOMException("simulated timeout", "TimeoutError");
    return new Response("<html>ok</html>", {
      status:200,
      headers:{"content-type":"text/html; charset=utf-8"}
    });
  });
  const result = await fetcher("https://farsi.khamenei.ir/speech-content/123");
  assert.equal(calls, 2);
  assert.equal(result.type, "بیانات");
  assert.match(result.url, /speech-content\/123/);
});

test("official page fetch does not retry when the parent request is cancelled", async () => {
  let calls = 0;
  const controller = new AbortController();
  controller.abort();
  const fetcher = createPageFetcher(async () => {
    calls += 1;
    throw new DOMException("aborted", "AbortError");
  });
  await assert.rejects(
    fetcher("https://farsi.khamenei.ir/speech-content/123", controller.signal),
    /official_page_request_aborted|aborted/
  );
  assert.equal(calls, 0);
});
