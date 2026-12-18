import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");
const digitsStart = source.indexOf("function digits(s)");
const digitsEnd = source.indexOf("\nfunction norm", digitsStart);
const citationStart = source.indexOf("function nahjCitation(row)");
const citationEnd = source.indexOf("\nasync function getNahjDocs", citationStart);
assert.ok(digitsStart >= 0 && digitsEnd > digitsStart);
assert.ok(citationStart >= 0 && citationEnd > citationStart);

const runtime = new Function(
  source.slice(digitsStart, digitsEnd) + "\n" +
  source.slice(citationStart, citationEnd) +
  "\nreturn { nahjCitation };"
)();

test("primary Nahj sections receive only canonical Persian-number citations", () => {
  assert.equal(
    runtime.nahjCitation({ source_role: "primary", canonical_reference: "خطبه ۱" }),
    "نهج‌البلاغه، خطبه ۱"
  );
  assert.equal(
    runtime.nahjCitation({ source_role: "primary", canonical_reference: "نامه 31" }),
    "نهج‌البلاغه، نامه ۳۱"
  );
  assert.equal(
    runtime.nahjCitation({ source_role: "primary", canonical_reference: "حکمت ١٥" }),
    "نهج‌البلاغه، حکمت ۱۵"
  );
});

test("supporting commentary is citable only when linked to a canonical primary section", () => {
  assert.equal(
    runtime.nahjCitation({
      source_role: "support",
      canonical_reference: "حکمت ۱۵",
      reference_id: "wisdom:15"
    }),
    "نهج‌البلاغه، حکمت ۱۵"
  );
  assert.equal(
    runtime.nahjCitation({
      source_role: "support",
      canonical_reference: "حکمت ۱۵",
      reference_id: null
    }),
    ""
  );
  assert.equal(
    runtime.nahjCitation({
      source_role: "support",
      canonical_reference: "حکمت ۱۵",
      reference_id: "commentary:15"
    }),
    ""
  );
});

test("invalid or inferred-looking references are never emitted", () => {
  assert.equal(runtime.nahjCitation({ source_role: "primary", canonical_reference: "شرح خطبه ۱" }), "");
  assert.equal(runtime.nahjCitation({ source_role: "primary", canonical_reference: "صفحه ۱۵" }), "");
  assert.equal(runtime.nahjCitation({ source_role: "support", canonical_reference: "نامه ۵۳" }), "");
});

test("Nahj assistant route and source-only citation policy are wired into the Worker", () => {
  assert.match(source, /var isNahj=b\.assistant==="nahj"/);
  assert.match(source, /search_nahj_source_chunks/);
  assert.match(source, /references=isNahj\?refs/);
  assert.match(source, /NAHJ_RULES/);
  assert.match(source, /canonical-nahj-only/);
});

test("Nahj source import accepts authenticated, resumable JSON batches and upserts idempotently", () => {
  assert.ok(source.includes("/api/admin/nahj-import"));
  assert.ok(source.includes("async function nahjAdminGuard"));
  assert.ok(source.includes('rows[0].role !== "admin"'));
  assert.ok(source.includes("application/json"));
  assert.ok(source.includes("sources.length > 100"));
  assert.ok(source.includes("Number.isSafeInteger(offset)"));
  assert.ok(source.includes("next_offset:nextOffset"));
  assert.ok(source.includes('on_conflict:"id"'));
  assert.ok(source.includes("resolution=merge-duplicates,return=minimal"));
});
