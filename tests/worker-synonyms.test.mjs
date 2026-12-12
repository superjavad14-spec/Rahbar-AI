import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");
const match = source.match(/const SYN=(\{[\s\S]*?\});/);
assert.ok(match, "SYN synonym map must exist in the Worker source");

const entries = [...match[1].matchAll(/"([^"]+)"\s*:\s*\[([^\]]*)\]/g)];
const keys = entries.map((entry) => entry[1]);
const map = Object.fromEntries(entries.map((entry) => [
  entry[1],
  [...entry[2].matchAll(/"([^"]+)"/g)].map((value) => value[1])
]));

test("synonym map has no duplicate keys", () => {
  assert.equal(keys.length, new Set(keys).size, "duplicate object keys silently overwrite earlier synonym lists");
});

test("national synonyms retain both وفاق and country expansions", () => {
  assert.ok(map["ملی"]?.includes("وفاق ملی"));
  assert.ok(map["ملی"]?.includes("کشور"));
  assert.ok(map["ملی"]?.includes("ملت"));
});

test("leader and government questions expand to related documented terms", () => {
  assert.ok(map["امام"]?.includes("ولی عصر"));
  assert.ok(map["زمان"]?.includes("امام زمان"));
  assert.ok(map["سیزدهم"]?.includes("رئیسی"));
  assert.ok(map["چهاردهم"]?.includes("پزشکیان"));
});

test("feedback guidance activates with the first small batch of reports", () => {
  assert.match(source, /if\(total>=3\)\{/);
  assert.match(source, /if\(count>=1&&count\/total>=0\.2\)lines\.push/);
});

test("evidence validation can return every selected supporting source", () => {
  assert.match(source, /ev\.slice\(0,12\)\.forEach/);
});
