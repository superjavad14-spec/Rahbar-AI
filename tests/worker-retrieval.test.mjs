import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../cloudflare/rahbar-ai-api/worker.js", import.meta.url), "utf8");
const supportStart = source.indexOf("function digits(s)");
const supportEnd = source.indexOf("\nfunction dateOf", supportStart);
const quoteStart = source.indexOf("function validQuote(q,t)");
const quoteEnd = source.indexOf("\nasync function callApinexFallback", quoteStart);
assert.ok(supportStart >= 0 && supportEnd > supportStart);
assert.ok(quoteStart >= 0 && quoteEnd > quoteStart);
const runtime = new Function(
  source.slice(supportStart, supportEnd) + "\n" +
  source.slice(quoteStart, quoteEnd) +
  "\nreturn { norm, validQuote };"
)();

test("accepts a direct quotation despite Persian character and whitespace normalization", () => {
  const sourceText = "وحدت و همدلی مردم، از مهم‌ترین عوامل پیشرفت کشور است.";
  const quote = "وحدت و همدلی مردم، از مهم‌ترین عوامل پیشرفت کشور است.";
  assert.equal(runtime.validQuote(quote, sourceText), true);
});

test("rejects a quotation assembled from matching words in a different order", () => {
  const sourceText = "وحدت و همدلی مردم، از مهم‌ترین عوامل پیشرفت کشور است.";
  const fabricated = "پیشرفت کشور است مردم وحدت و همدلی مهم‌ترین عوامل";
  assert.equal(runtime.validQuote(fabricated, sourceText), false);
});

test("model evidence instructions require a sufficiently long continuous quotation", () => {
  assert.match(source, /دست\u200cکم ۲۸ نویسه/);
  assert.match(source, /به\u200cصورت پیوسته و عیناً/);
});

test("rejects short or unsupported quotations", () => {
  assert.equal(runtime.validQuote("وحدت ملی", "وحدت ملی مهم است."), false);
  assert.equal(runtime.validQuote("عدالت اجتماعی و اقتصادی در اولویت است.", "متن دیگری درباره اقتصاد."), false);
});

test("preserves Persian hamza in common words used by official documents", () => {
  assert.equal(runtime.norm("مسئولان"), "مسئولان");
  assert.equal(runtime.norm("مسئله"), "مسئله");
});
