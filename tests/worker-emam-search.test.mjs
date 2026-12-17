import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");
const helperStart = source.indexOf("function officialEmamUrl(");
const helperEnd = source.indexOf("\nasync function getDocs()", helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, "EMAM.COM retrieval helpers must exist");
const helperSource = source.slice(helperStart, helperEnd);

function loadEmamHelpers(fetchImpl) {
  const prelude = `
const MARTYR_CACHE_TTL = 300000;
const MARTYR_CACHE_MAX = 32;
const emamSearchCache = new Map();
function norm(value) { return String(value || "").toLowerCase().replace(/\\s+/g," ").trim(); }
function tok(value) { return norm(value).split(/\\s+/).filter(Boolean); }
function officialSearchQueries(question) { return [question, "گسترش " + question]; }
function decodeHtmlEntities(value) { return String(value || "").replace(/&amp;/g,"&"); }
function officialPageText() { return {title:"سند رسمی آزمایشی",text:"متن سند اولیه امام خمینی ".repeat(30)}; }
function dateOf() { return 14000101; }
${helperSource}
return {officialEmamUrl,getEmamDocs};
`;
  return new Function("fetch","AbortSignal","console",prelude)(
    fetchImpl,AbortSignal,{warn(){}}
  );
}

test("EMAM.COM URL validation rejects other domains", () => {
  const {officialEmamUrl} = loadEmamHelpers(async () => { throw new Error("unexpected fetch"); });
  assert.equal(officialEmamUrl("https://emam.com/posts/view/123"),"https://emam.com/posts/view/123");
  assert.equal(officialEmamUrl("https://sub.emam.com/posts/view/123"),"https://sub.emam.com/posts/view/123");
  assert.equal(officialEmamUrl("https://emam.com.evil.test/posts/view/123"),"");
  assert.equal(officialEmamUrl("https://evil.test/posts/view/123"),"");
});

test("Imam retrieval uses EMAM.COM's own full-site search and fetches only same-origin post pages", async () => {
  const requested=[];
  const fetcher=async value=>{
    const url=String(value);requested.push(url);
    if(url.includes("/posts/search?")){
      return new Response('<html><a href="/posts/view/123/example">نتیجه</a><a href="https://evil.test/posts/view/999">نامعتبر</a></html>',{status:200,headers:{"content-type":"text/html"}});
    }
    if(url==="https://emam.com/posts/view/123/example"){
      return new Response("<html><title>سند رسمی</title></html>",{status:200,headers:{"content-type":"text/html"}});
    }
    throw new Error("unexpected URL: "+url);
  };
  const {getEmamDocs}=loadEmamHelpers(fetcher);
  const docs=await getEmamDocs("عدالت اجتماعی");
  assert.ok(requested.some(url=>url.includes("/posts/search?q=")&&url.includes("&type=all")));
  assert.ok(requested.includes("https://emam.com/posts/view/123/example"));
  assert.equal(docs.length,1);
  assert.equal(docs[0].url,"https://emam.com/posts/view/123/example");
  assert.equal(docs[0].type,"صفحه رسمی EMAM.COM");
});
