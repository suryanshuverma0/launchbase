import test from "node:test";
import assert from "node:assert/strict";
import { report, decode, day } from "./metrics.js";
import { snippet } from "./site.js";
test("visitors stay separate per site and repeat goal clicks do not inflate conversion rate", () => {
  const now = Date.now();
  const e = (app, action, source, days = 0) =>
    decode({
      visitor: "same",
      session: "s",
      ts: new Date(now - days * day).toISOString(),
      app,
      source,
      path: "/",
      action,
    });
  const data = report(
    [
      e("a", "view", "v2|Google|Mobile|Chrome|Launch"),
      e("a", "link", "goal|Signup"),
      e("a", "link", "goal|Signup"),
      e("b", "view", "Direct"),
      e("b", "view", "Direct", 7),
    ],
    7,
  );
  assert.equal(data.visitors, 2);
  assert.equal(data.visits, 2);
  assert.equal(data.goals, 2);
  assert.equal(data.rate, 50);
  assert.equal(data.current[0].campaign, "Launch");
  assert.equal(data.prior.visitors, 1);
});
test("tracking is standalone browser JS", () => {
  const code = snippet("abc", "http://localhost");
  assert.match(code, /navigator.userAgent/);
  assert.doesNotMatch(code, /__name|Cloudflare-Workers/);
  new Function(code.slice(8, -9));
});
import { sendLink } from "./email-reset.js";
import { authorize } from "./auth.js";
test("owner email reset checks identity, expires, rejects reuse and revokes sessions", async (t) => {
  const db = { sessions: [{ key: "active" }] },
    store = {
      get: (k) => db[k],
      put: (k, v) =>
        typeof k === "string" ? (db[k] = v) : Object.assign(db, k),
    };
  const env = {
    OWNER_EMAIL: "owner@example.org",
    SUPABASE_URL: "https://example.org",
  };
  let mail = env.OWNER_EMAIL;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    if (url.includes("/otp?")) {
      assert.equal(body.email, env.OWNER_EMAIL);
      assert.equal(body.code_challenge_method, "s256");
      return Response.json({});
    }
    if (url.includes("grant_type=pkce")) {
      assert.equal(body.code_verifier, db.mail.verifier);
      return Response.json({
        user: { email: mail, email_confirmed_at: "verified" },
        access_token: "test",
      });
    }
    return Response.json({});
  });
  const attempt = () =>
    authorize(
      { store, env },
      "reset",
      "new test password",
      "a".repeat(36),
      "test",
    );
  assert.equal(await sendLink(store, env), null);
  assert.match(await sendLink(store, env), /recently/);
  db.mail.sent -= 910000;
  assert.match(await attempt(), /expired/);
  db.mail.sent = Date.now();
  mail = "wrong@example.org";
  assert.match(await attempt(), /expired/);
  assert.equal(db.sessions.length, 1);
  mail = env.OWNER_EMAIL;
  assert.equal(await attempt(), null);
  assert.deepEqual(db.sessions, []);
  assert.match(await attempt(), /expired/);
  assert.equal(
    await authorize({ store, env }, "login", "new test password", null, "test"),
    null,
  );
});
import { journey } from "./metrics.js";
test("journey counts cumulative time once per page and excludes checkpoints from clicks", () => {
  const ts = new Date().toISOString();
  const s = [
    "v3|p|Mobile|Chrome|NP|Search|cpc|Summer",
    "j3|p|5000|4000|1000|38|time|",
    "j3|p|9000|7000|1600|62|hidden|",
    "v3|q|Mobile|Chrome|NP|Direct||",
    "j3|q|5000|5000|0|0|click|Tutorial",
  ].map((source) =>
    decode({ source, action: source.startsWith("v3") ? "view" : "link", ts }),
  );
  const x = journey(s);
  assert.equal(x.active, 12000);
  assert.equal(x.scroll, 1600);
  assert.equal(x.depth, 62);
  assert.equal(x.entry.campaign, "Summer");
  assert.equal(report(s, 7).clicks, 1);
  assert.equal(journey([{ ts, action: "view" }]).measured, false);
});
import { mainClicks } from "./metrics.js";
test("main button report counts people once and names the button, source and delay", () => {
  const at = Date.now() - 60000;
  const e = (visitor, session, source, ms = 0) =>
    decode({
      app: "a",
      visitor,
      session,
      source,
      action: source.startsWith("v3")
        ? "view"
        : source.includes("|cta|")
          ? "link"
          : "play",
      ts: new Date(at + ms).toISOString(),
      path: "/",
    });
  const r = report(
    [
      e("one", "s1", "v3|p|Mobile|Chrome|NP|Google||"),
      e("one", "s1", "j3|p|8000|8000|0|0|play|Get the app · top menu", 8000),
      e("one", "s1", "j3|p|9000|9000|0|0|play|Google Play · download", 9000),
      e("two", "s2", "v3|q|Desktop|Chrome|IN|Direct||"),
      e("three", "s3", "v3|r|Desktop|Chrome|IN|Reddit||"),
      {
        ...e(
          "three",
          "s3",
          "j3|r|2000|2000|0|0|cta|Get it on GitHub · top of page|GitHub",
          2000,
        ),
      },
    ],
    7,
  );
  const x = mainClicks(r.paths);
  assert.equal(x.clicks.length, 3);
  assert.equal(x.people, 2);
  assert.equal(x.rate, 66.7);
  assert.equal(x.typical, 2000);
  assert.deepEqual(
    x.clicks.map((c) => c.label),
    [
      "Google Play · download",
      "Get the app · top menu",
      "Get it on GitHub · top of page",
    ],
  );
  assert.deepEqual(
    x.clicks.map((c) => c.to),
    ["Google Play", "Google Play", "GitHub"],
  );
  assert.equal(r.main, 3);
  assert.equal(x.clicks[0].entry.source, "Google");
  assert.equal(mainClicks([]).typical, null);
});
