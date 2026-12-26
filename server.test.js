import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
// Uses made-up credentials and an address that does not exist, so nothing live can be reached.
test("the local app refuses to change websites tracked online", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lb-server-"));
  const base = "http://127.0.0.1:4193";
  const server = spawn(process.execPath, ["server.js"], {
    env: {
      PATH: process.env.PATH,
      HOME: dir,
      PORT: "4193",
      LOCAL_DATABASE: path.join(dir, "db"),
      LAUNCHBASE_READ: "fake",
      SUPABASE_URL: "http://127.0.0.1:9",
      SUPABASE_PUBLISHABLE_KEY: "fake",
    },
    stdio: "ignore",
  });
  try {
    for (
      let i = 0;
      !(await fetch(base + "/api/drafts").then(
        (r) => r.ok,
        () => false,
      ));
      i++
    ) {
      if (i > 150) throw Error("Server did not start");
      await new Promise((r) => setTimeout(r, 100));
    }
    for (const [method, url] of [
      ["POST", "/api/apps"],
      ["DELETE", "/api/apps/any"],
    ]) {
      const r = await fetch(base + url, {
        method,
        headers: { "content-type": "application/json", "x-portfolio": "local" },
        body: "{}",
      });
      assert.equal(r.status, 400);
      assert.match((await r.json()).error, /online dashboard/);
    }
    assert.equal(
      (await fetch(base + "/api/drafts", { method: "POST" })).status,
      403,
    );
  } finally {
    server.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
