import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
test("the Supabase setup records events and only the private token can read them", async () => {
  const db = new PGlite();
  const sql = fs
    .readFileSync("cloud.sql", "utf8")
    .replace(
      "__TOKEN_HASH__",
      createHash("sha256").update("private").digest("hex"),
    );
  await db.exec("create role anon; create role authenticated;");
  await db.exec(sql);
  await db.exec(sql);
  await db.exec("set role anon");
  const call = async (token, op, ids, after = 0) =>
    (
      await db.query(
        "select public.launchbase_dashboard($1,$2,$3,'2000-01-01',$4) r",
        [token, op, ids, after],
      )
    ).rows[0].r;
  const track = (site, kind) =>
    db.query("select public.portfolio_track($1,'v','s',$2,'/','ref')", [
      site,
      kind,
    ]);
  await assert.rejects(call("wrong", "report", ["a"]), /Not allowed/);
  await assert.rejects(call("wrong", "register", ["a"]), /Not allowed/);
  await assert.rejects(
    db.query("select * from public.portfolio_events"),
    /permission denied/,
  );
  await call("private", "register", ["a"]);
  await call("private", "register", ["a"]);
  await track("a", "view");
  await track("a", "play");
  await track("a", "made-up");
  await track("unknown", "view");
  const events = await call("private", "report", ["a"]);
  assert.deepEqual(
    events.map((e) => e.action),
    ["view", "play"],
  );
  assert.equal(
    (await call("private", "report", ["a"], events[0].seq)).length,
    1,
  );
  await call("private", "remove", ["a"]);
  assert.deepEqual(await call("private", "report", ["a"]), []);
  await db.close();
});
