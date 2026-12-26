import { cloud, cloudEvents, dashboard, enabled } from "./cloud.js";
import { registerSearch } from "./search.js";
import { playReport } from "./play.js";
import fs from "node:fs";
import express from "express";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { PGlite } from "@electric-sql/pglite";
import { snippet } from "./site.js";
import { gaReport } from "./ga.js";
import { registerBuilder } from "./builder.js";
import { accounts, generatePersonal } from "./engines.js";
import { registerSite, wrangler } from "./publisher.js";
if (fs.existsSync(".env")) process.loadEnvFile(".env");
const env = process.env,
  port = Number(env.PORT || 4173),
  origin = "http://127.0.0.1:" + port;
if (
  port === 4173 &&
  !env.DATABASE_URL &&
  !env.LOCAL_DATABASE &&
  fs.existsSync(".env.launchbase")
)
  process.loadEnvFile(".env.launchbase");
fs.mkdirSync(".data", { recursive: true });
const db = env.DATABASE_URL
  ? new pg.Pool({ connectionString: env.DATABASE_URL })
  : new PGlite(env.LOCAL_DATABASE || ".data/pg");
const sql = fs.readFileSync("schema.sql", "utf8");
if (db.exec) await db.exec(sql);
else await db.query(sql);
const rows = async (q, args) => (await db.query(q, args)).rows;
const get = async (id) => {
  const a = (
    await rows(
      "select data from portfolio_apps where id=$1 or data->>'analyticsId'=$1",
      [id],
    )
  )[0]?.data;
  if (!a) throw Error("App not found");
  return a;
};
const save = (a) =>
  rows(
    "insert into portfolio_apps(id,data) values ($1,$2) on conflict(id) do update set data=excluded.data",
    [a.id, JSON.stringify(a)],
  );
if (enabled() && env.REGISTER_LOCAL_SITES === "yes")
  await cloud(
    "register",
    (await rows("select id from portfolio_apps")).map((x) => x.id),
  );
const app = express();
app.use((req, res, next) => {
  if (!["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host))
    return res.sendStatus(403);
  if (req.path === "/collect" || req.path.startsWith("/public/")) {
    res.set({
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "content-type",
    });
    if (req.method === "OPTIONS") return res.sendStatus(204);
  } else if (req.method !== "GET" && req.headers["x-portfolio"] !== "local")
    return res.sendStatus(403);
  res.set("Cross-Origin-Resource-Policy", "same-origin");
  next();
});
const archive = (a) =>
  fs.writeFileSync(".data/archived-" + a.id + ".json", JSON.stringify(a), {
    mode: 0o600,
  });
registerBuilder(app, {
  rows,
  origin,
  archive,
  wrangler,
  registerSite,
  generate: generatePersonal,
});
accounts(app);
// Tracked websites are shared with the online dashboard, so changes belong there.
const manage = (req, res, next) =>
  enabled()
    ? res
        .status(400)
        .json({ error: "Manage tracked websites in the online dashboard." })
    : next();
app.use(express.json({ limit: "32kb" }));
registerSearch(app, get);
app.post("/collect", async (req, res) => {
  if (enabled()) return res.sendStatus(404);
  const { site, v, s, kind, page, ref } = req.body;
  await rows("select portfolio_track($1,$2,$3,$4,$5,$6)", [
    site,
    v,
    s,
    kind,
    page,
    ref,
  ]);
  res.sendStatus(204);
});
app.get("/api/state", async (req, res) => {
  const n = [7, 30, 90].includes(+req.query.days) ? +req.query.days : 30;
  const apps = (
    await rows("select data from portfolio_apps order by created desc")
  )
    .map((x) => x.data)
    .filter((a) => a.published || !a.design)
    .map((a) => ({
      ...a,
      id: a.analyticsId || a.id,
      domain: a.domain || a.published,
    }));
  const events = enabled()
    ? await cloudEvents(
        apps.map((a) => a.id),
        n,
      )
    : await rows(
        "select app,visitor,session,action,path,source,ts from portfolio_events where ts >= date_trunc('day',now() at time zone 'utc') - ($1::int * interval '1 day') order by ts",
        [2 * n - 1],
      );
  res.json({
    apps: apps.map(summary),
    builder: true,
    dashboard: enabled() ? dashboard() : "",
    events,
    cloud: enabled() || !!env.DATABASE_URL,
    tracking: !snippet("x", origin).includes(origin),
    google: !!env.GOOGLE_APPLICATION_CREDENTIALS,
    play: !!env.PLAY_REPORT_BUCKET,
  });
});
app.post("/api/apps", manage, async (req, res) => {
  const { id, name, url, pkg = "", property = "" } = req.body;
  const prev = id ? await get(id) : { id: randomUUID(), color: "#5748e8" };
  if (prev.design) throw Error("Edit this website from My products");
  if (!name?.trim()) throw Error("Enter a website name");
  let domain = "";
  if (url?.trim()) {
    const address = new URL(
      /^https?:\/\//i.test(url.trim()) ? url.trim() : "https://" + url.trim(),
    );
    domain = address.hostname;
    if (
      address.username ||
      address.password ||
      address.port ||
      !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)
    )
      throw Error("Enter a public website domain");
    if (
      (
        await rows(
          "select id from portfolio_apps where lower(coalesce(nullif(data->>'domain',''),data->>'published'))=$1 and id<>$2",
          [domain, prev.id],
        )
      ).length
    )
      throw Error("This domain is already listed");
  }
  if (!domain) throw Error("Enter a website URL");
  if (pkg && !/^[\w]+(\.[\w]+)+$/.test(pkg))
    throw Error("Enter the Android package name");
  if (property && !/^\d+$/.test(property))
    throw Error("Enter a numeric GA4 property ID");
  const a = {
    ...prev,
    name: name.trim(),
    domain,
    pkg,
    property,
    category: ["Website", "Product", "Android app"].includes(req.body.category)
      ? req.body.category
      : pkg
        ? "Android app"
        : "Website",
    external: true,
  };
  await cloud("register", [a.id]);
  await save(a);
  res.json(summary(a));
});
app.delete("/api/apps/:id", async (req, res) => {
  const a = await get(req.params.id);
  if (a.design) throw Error("Delete this website from My products");
  // With an online dashboard this only clears the local list. Its visits are deleted there.
  archive(a);
  await rows("delete from portfolio_apps where id=$1", [a.id]);
  res.json({});
});
function summary({
  id,
  name,
  domain,
  published,
  icon,
  color,
  pkg,
  property,
  design,
  category,
}) {
  return {
    id,
    name,
    domain,
    published,
    icon,
    color,
    pkg,
    property,
    category: category || (pkg ? "Android app" : "Website"),
    built: !!design,
  };
}
app.get("/api/snippet/:id", async (req, res) => {
  const a = await get(req.params.id);
  res.json({ code: snippet(a.id, origin) });
});
app.get("/api/play/:id", async (req, res) => {
  const a = await get(req.params.id);
  try {
    res.json(await playReport(a.pkg));
  } catch {
    res.status(400).json({
      error:
        "No current-month Play Console report. Check PLAY_REPORT_BUCKET, service account report access and package.",
    });
  }
});
app.get("/api/ga/:id", async (req, res) => {
  const a = await get(req.params.id);
  try {
    res.json(await gaReport(a));
  } catch {
    res.status(400).json({
      error:
        "Check the GA4 property, Analytics Data API and service account Viewer access.",
    });
  }
});
app.use(express.static("dist"));
app.use((err, req, res, next) =>
  res.status(400).json({ error: err.message.slice(0, 180) }),
);
app.listen(port, "127.0.0.1", () => console.log(origin));
