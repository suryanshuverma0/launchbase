import { canvas } from "./canvas.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readReport } from "./play.js";
import { snippet } from "./site.js";
test("Play Console device stats aggregate by package and day", () => {
  const data = Buffer.from(
    "\uFEFFDate,Package Name,Country,Daily Device Installs,Daily Device Uninstalls\n2026-01-01,com.example,US,10,3\n2026-01-01,com.example,NP,3,1\n2026-01-01,com.other,US,14,6",
    "utf16le",
  );
  assert.deepEqual(readReport(data, "com.example"), {
    "2026-01-01": { installs: 13, uninstalls: 4 },
  });
});
test("website escapes imported text and includes store link", () => {
  const html = canvas({
    name: "<script>",
    pkg: "com.example",
    features: [],
    shots: [],
  });
  assert(!html.includes("<title><script>"));
  assert(html.includes("&lt;script&gt;"));
  assert(html.includes("details?id=com.example"));
});
test("tracking script is executable", () => {
  new Function(snippet("abc", "http://localhost").slice(8, -9));
});
import { init, normalize, block } from "./design.js";
import { pages, importPage } from "./workspace.js";
test("multiple pages export working navigation and sitemap", () => {
  const a = {
    id: "ABCDEF",
    name: "Unit test",
    domain: "example.com",
    features: [],
    shots: [],
  };
  a.design = init(a);
  a.design.pages.push({
    slug: "terms",
    name: "Terms",
    blocks: [block("text")],
  });
  const { files } = pages(a, {});
  assert(files["index.html"].includes('href="/terms/"'));
  assert(files["terms/index.html"].includes("Your story"));
  assert(files["sitemap.xml"].includes("https://example.com/terms"));
  a.design.pages[1].slug = "../bad";
  assert.throws(() => normalize(a));
});
test("owned-site import converts relative links and removes scripts and forms", async () => {
  const r = await importPage({
    html: '<html><head><title>Import</title></head><body><h1>Hello</h1><a onclick="x()" href="/privacy">Privacy</a><form></form><script>alert(1)</script></body></html>',
    url: "https://example.com",
  });
  assert(!/script|onclick|form/.test(r.html));
  assert(r.html.includes("https://example.com/privacy"));
});
test("preview and public output separate custom JavaScript and hidden sections", () => {
  const a = { name: "Demo", shots: [], features: [] };
  a.design = init(a);
  a.design.pages[0].blocks = [
    { ...block("custom"), js: "window.testOnly=true" },
    { ...block("hero"), title: "INVISIBLE", hidden: true },
  ];
  assert(!canvas(a, { edit: true }).includes("window.testOnly"));
  assert(canvas(a).includes("window.testOnly"));
  assert(!canvas(a).includes("INVISIBLE"));
});
