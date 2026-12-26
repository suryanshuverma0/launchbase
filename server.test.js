import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
// Uses made-up credentials and an address that does not exist, so nothing live can be reached.
test("the local app refuses to change websites tracked online", async () => {
  const archived = ".data/archived-tracked.json";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lb-server-"));
  const base = "http://127.0.0.1:4193";
  const seed = new PGlite(path.join(dir, "db"));
  await seed.exec(fs.readFileSync("schema.sql", "utf8"));
  for (const a of [
    { id: "tracked", name: "Mistake", domain: "mistake.test" },
    { id: "built", name: "Built", design: {} },
  ])
    await seed.query("insert into portfolio_apps(id,data) values($1,$2)", [
      a.id,
      JSON.stringify(a),
    ]);
  await seed.close();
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
    const call = (method, url) =>
      fetch(base + url, {
        method,
        headers: { "content-type": "application/json", "x-portfolio": "local" },
        body: "{}",
      });
    const r = await call("POST", "/api/apps");
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /online dashboard/);
    // A website added by mistake can leave the local list without touching the online reports.
    assert.equal((await call("DELETE", "/api/apps/tracked")).status, 200);
    assert.ok(fs.existsSync(archived));
    assert.equal((await call("DELETE", "/api/apps/tracked")).status, 400);
    const built = await call("DELETE", "/api/apps/built");
    assert.equal(built.status, 400);
    assert.match((await built.json()).error, /My products/);
    assert.equal(
      (await fetch(base + "/api/drafts", { method: "POST" })).status,
      403,
    );
  } finally {
    server.kill();
    fs.rmSync(archived, { force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
