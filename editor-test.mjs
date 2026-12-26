// Browser check of the builder. Uses a throwaway database, a stand-in AI and a stand-in publish reply.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "launchbase-e2e-"));
const shots = process.env.SHOTS || dir;
const reply = JSON.stringify({
  concept: "Paper tag",
  reply: "Built a paper tag scene.",
  seo: "Tidy",
  description: "Lists",
  css: ".open{padding:80px 6%;background:#fff3ce}.open h1{font:400 64px Georgia}",
  blocks: [
    {
      type: "custom",
      name: "Opening",
      html: '<div class="open"><h1>One tap and done</h1><a href="https://play.google.com/store/apps/details?id=com.example.tidy">Get it</a></div>',
    },
    { type: "custom", name: "Ending", html: "<p>See you soon</p>" },
  ],
});
fs.writeFileSync(path.join(dir, "reply.json"), reply);
fs.writeFileSync(
  path.join(dir, "codex"),
  `#!/bin/sh\nif [ "$1" = login ]; then echo "Logged in using ChatGPT"; exit 0; fi\ncat >/dev/null\ncat "${dir}/reply.json"\n`,
  { mode: 0o755 },
);
const port = 4187,
  url = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    PORT: port,
    LOCAL_DATABASE: path.join(dir, "db"),
    PATH: dir + ":" + process.env.PATH,
  },
  stdio: ["ignore", "ignore", "inherit"],
});
let browser;
try {
  for (let i = 0; ; i++) {
    if (
      await fetch(url + "/api/state").then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    if (i > 100 || server.exitCode !== null)
      throw Error("Server did not start");
    await new Promise((r) => setTimeout(r, 150));
  }
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--no-sandbox"],
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const frame = p.frameLocator("iframe");
  const saved = () => p.getByText("Saved", { exact: true }).waitFor();
  const shot = (n) => p.screenshot({ path: path.join(shots, n + ".png") });
  await p.route("**/api/import", (r) =>
    r.fulfill({
      json: {
        pkg: "com.example.tidy",
        source: "com.example.tidy",
        kind: "Android app",
        link: "https://play.google.com/store/apps/details?id=com.example.tidy",
        action: "Get it on Google Play",
        facts: "Price | Free",
        features: ["Fast"],
        name: "Tidy",
        genre: "TOOLS",
        store: {},
        headline: "Lists that stay short",
        summary: "Small lists.",
        description: "Lists\n• Fast\n• Offline",
        shots: [],
        icon: "",
      },
    }),
  );
  await p.goto(url + "/");
  await p.getByRole("heading", { name: /My products/ }).waitFor();
  await click("New website");
  await p
    .getByLabel("Product link or folder")
    .fill("https://play.google.com/store/apps/details?id=com.example.tidy");
  await click("Read this product");
  await frame.getByText("Lists that stay short").first().waitFor();
  await shot("1-imported");
  await p.getByLabel("Design engine").selectOption("ChatGPT (Codex)");
  await click("Generate website");
  await frame.getByText("One tap and done").waitFor();
  await p.getByText("Built a paper tag scene.").waitFor();
  await shot("2-ai");
  await frame.getByText("Price", { exact: true }).waitFor();
  await click("Undo");
  await frame.getByText("Lists that stay short").first().waitFor();
  await click("Redo");
  await frame.getByText("One tap and done").waitFor();
  await click("Undo");
  await click("Sections");
  await click("Hero");
  await p.getByLabel("Title", { exact: true }).fill("A new title");
  await frame.getByText("A new title").first().waitFor();
  await click("Save draft");
  await saved();
  await p.getByLabel("Design engine").selectOption("Free tools");
  await p.getByLabel("Design prompt").fill("add faq and dark");
  await click("Generate website");
  await frame.getByText("Frequently asked questions").waitFor();
  await click("Style");
  await click("Aa Editorial");
  await click("More");
  await click("Pages & SEO");
  await click("New page");
  await p.getByLabel("Page name").fill("About");
  await p.getByLabel("Address", { exact: true }).fill("about");
  await click("Save draft");
  await saved();
  const drafts = await (await fetch(url + "/api/drafts")).json();
  assert.equal(drafts[0].pages, 2);
  await click("More");
  await click("Version history");
  await p.locator(".edRow").nth(1).waitFor();
  await p.locator(".edRow").last().click();
  await frame.getByText("A new title").first().waitFor();
  await frame
    .getByText("Frequently asked questions")
    .waitFor({ state: "detached" });
  for (const [name, w] of [
    ["Tablet", 768],
    ["Phone", 390],
    ["Desktop", 1100],
  ]) {
    await click(name);
    assert.equal(
      await p.locator("iframe").evaluate((f) => f.style.width),
      w + "px",
    );
  }
  await click("Save draft");
  await saved();
  const id = drafts[0].id;
  let published = 0;
  await p.route("**/api/publish/*", async (r) => {
    published++;
    const a = await (await fetch(url + "/api/drafts/" + id)).json();
    await r.fulfill({
      json: {
        ...a,
        project: "tidy-1",
        published: "tidy-1.pages.dev",
        analyticsId: "x",
      },
    });
  });
  await click("Publish");
  await p.getByText("Live at tidy-1.pages.dev", { exact: false }).waitFor();
  assert.equal(published, 1);
  await p.getByRole("link", { name: "Open live website" }).waitFor();
  await shot("3-published");
  await click("Exit editor");
  await p
    .getByText("Lists that stay short")
    .or(p.getByText("A new title"))
    .first()
    .waitFor();
  await shot("4-my-apps");
  await click("Edit");
  await frame.getByText("A new title").first().waitFor();
  await p.reload();
  await frame.getByText("A new title").first().waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("5-phone-editor");
  await click("Exit editor");
  await p.getByRole("heading", { name: /My products/ }).waitFor();
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "phone overflow",
  );
  await shot("6-phone-apps");
  await p.setViewportSize({ width: 1440, height: 900 });
  await click("Overview");
  await p.getByRole("heading", { name: "Overview" }).waitFor();
  const t = await browser.newPage();
  await t.goto(url + "/site/" + id);
  await t.getByText("A new title").first().waitFor();
  assert.deepEqual(errors, []);
  console.log("Builder journey passed");
} finally {
  await browser?.close();
  server.kill();
  fs.rmSync(dir, { recursive: true, force: true });
}
