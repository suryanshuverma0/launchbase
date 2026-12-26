import { canvas } from "./canvas.js";
import { init } from "./design.js";
import { escape } from "./site.js";
import { zipSync, strToU8 } from "fflate";
import { bundle } from "./assets.js";
import { load } from "cheerio";
import express from "express";
import https from "node:https";
import dns from "node:dns/promises";
import ipaddr from "ipaddr.js";

export async function fetchPage(url, depth = 0) {
  if (
    depth > 4 ||
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password
  )
    throw Error("Enter a public HTTPS address");
  const addr = await dns.lookup(url.hostname);
  if (ipaddr.process(addr.address).range() !== "unicast")
    throw Error("Only public sites can be imported");
  return new Promise((resolve, reject) => {
    const request = https
      .get(
        url,
        {
          agent: false,
          family: addr.family,
          lookup: (h, o, cb) => cb(null, addr.address, addr.family),
          signal: AbortSignal.timeout(12000),
        },
        (r) => {
          if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) {
            r.resume();
            return resolve(
              fetchPage(new URL(r.headers.location, url), depth + 1),
            );
          }
          if (
            r.statusCode !== 200 ||
            !r.headers["content-type"]?.includes("text/html")
          ) {
            r.resume();
            return reject(
              Error(
                "Unable to import HTML. Try uploading the saved HTML file.",
              ),
            );
          }
          const parts = [];
          let bytes = 0;
          r.on("data", (buf) => {
            bytes += buf.length;
            if (bytes > 2500000) {
              r.destroy();
              reject(Error("HTML exceeds 2.5 MB"));
            } else parts.push(buf);
          });
          r.on("end", () =>
            resolve({ raw: Buffer.concat(parts).toString(), url }),
          );
          r.on("error", reject);
        },
      )
      .on("error", reject);
  });
}
export async function importPage(data) {
  const { raw, url } = data.html
    ? { raw: data.html, url: data.url || "https://example.invalid/" }
    : await fetchPage(new URL(data.url));
  const $ = load(raw);
  const name = $("title").first().text(),
    title = $("h1").first().text();
  $(
    "script,object,embed,iframe,base,meta,form,noscript,link:not([rel=stylesheet])",
  ).remove();
  $("*").each((i, el) => {
    for (const [k, v] of Object.entries(el.attribs)) {
      if (/^on|^srcdoc$|^srcset$/i.test(k)) $(el).removeAttr(k);
      else if (["href", "src", "poster"].includes(k) && !v.startsWith("#")) {
        try {
          const u = new URL(v, url);
          if (u.protocol === "https:") $(el).attr(k, u.href);
          else $(el).removeAttr(k);
        } catch {
          $(el).removeAttr(k);
        }
      }
    }
  });
  return { name, title, html: $("head").html() + $("body").html() };
}
export async function storeInfo(pkg) {
  const store = (await import("google-play-scraper")).default;
  const info = await store.app({ appId: pkg, country: "us", lang: "en" });
  let reviews = [];
  try {
    const r = await store.reviews({
      appId: pkg,
      lang: "en",
      country: "us",
      sort: store.sort.NEWEST,
      num: 3,
    });
    reviews = r.data
      .slice(0, 3)
      .map((x) => ({ text: x.text?.slice(0, 320), score: x.score }));
  } catch {}
  return {
    version: info.version,
    rating: info.score?.toFixed(1),
    reviews,
    notes: info.recentChanges?.slice(0, 600),
    updated: new Date().toISOString(),
  };
}
export function projectName(a) {
  const slug =
    a.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 35) || "app";
  return a.project || slug + "-" + a.id.slice(0, 6);
}
export function pages(a, options) {
  const urls = init(a).pages;
  const website =
    "https://" + (a.domain || a.published || projectName(a) + ".pages.dev");
  const html = Object.fromEntries(
    urls.map((p) => [
      p.slug,
      canvas(a, { ...options, domain: website.slice(8), slug: p.slug }),
    ]),
  );
  const files = Object.fromEntries(
    urls.map((p) => [
      p.slug ? p.slug + "/index.html" : "index.html",
      html[p.slug],
    ]),
  );
  files["sitemap.xml"] =
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls
      .filter((p) => !p.unlisted)
      .map(
        (p) =>
          "<url><loc>" +
          escape(website + "/" + p.slug + (p.slug ? "/" : "")) +
          "</loc></url>",
      )
      .join("") +
    "</urlset>";
  files["robots.txt"] =
    "User-agent: *\nAllow: /\nSitemap: " + website + "/sitemap.xml";
  return { files, html };
}
export function register(app, { get, rows, local, large, mediaRoot }) {
  const versions = async (a, kind) =>
    rows("insert into portfolio_versions(app,kind,data) values($1,$2,$3)", [
      a.id,
      kind,
      JSON.stringify(a),
    ]);
  app.post("/api/website", large, async (req, res) =>
    res.json(await importPage(req.body)),
  );
  app.get("/api/history/:id", async (req, res) =>
    res.json(
      await rows(
        "select id,created,kind,data->>'name' as name from portfolio_versions where app=$1 order by id desc",
        [req.params.id],
      ),
    ),
  );
  app.get("/api/history/:id/:version", async (req, res) =>
    res.json(
      (
        await rows(
          "select data from portfolio_versions where app=$1 and id=$2",
          [req.params.id, req.params.version],
        )
      )[0]?.data || {},
    ),
  );
  app.get("/api/inbox", async (req, res) =>
    res.json(
      await rows(
        "select i.*,a.data->>'name' as name from portfolio_inbox i join portfolio_apps a on i.app=a.id order by i.created desc limit 1000",
      ),
    ),
  );
  app.delete("/api/inbox/:id", async (req, res) => {
    await rows("delete from portfolio_inbox where id=$1", [req.params.id]);
    res.json({});
  });
  app.post(
    "/public/submit",
    express.json({ limit: "32kb" }),
    async (req, res) => {
      const { site, kind, email, body } = req.body;
      await rows("select portfolio_submit($1,$2,$3,$4)", [
        site,
        kind,
        email,
        body,
      ]);
      res.json(1);
    },
  );
  app.post(
    "/public/live",
    express.json({ limit: "32kb" }),
    async (req, res) => {
      const a = await get(req.body.site);
      res.json({ revision: a.revision, store: a.store });
    },
  );
  app.get("/api/source/:id", async (req, res) => {
    const a = await get(req.params.id),
      { files } = pages(a, {});
    files["launchbase.json"] = JSON.stringify(
      a,
      (k, v) => (["conversation", "walkthrough"].includes(k) ? undefined : v),
      2,
    );
    res
      .attachment("website.zip")
      .send(
        Buffer.from(
          zipSync(
            Object.fromEntries(
              Object.entries(bundle(files, "", mediaRoot)).map(([k, v]) => [
                k,
                typeof v === "string" ? strToU8(v) : new Uint8Array(v),
              ]),
            ),
          ),
        ),
      );
  });
  app.get("/site/:id/:slug", async (req, res) => {
    const a = await get(req.params.id);
    if (!init(a).pages.some((p) => p.slug === req.params.slug))
      return res.sendStatus(404);
    res.set(
      "Content-Security-Policy",
      "sandbox allow-scripts allow-forms allow-popups",
    );
    res.type("html").send(canvas(a, { ...local(a), slug: req.params.slug }));
  });
  app.post(
    "/api/refresh-store",
    express.json({ limit: "32kb" }),
    async (req, res) => {
      if (!/^[\w.]+$/.test(req.body.pkg)) throw Error("Choose a Play package");
      res.json(await storeInfo(req.body.pkg));
    },
  );
  let checking = false;
  async function syncStore() {
    if (checking) return;
    checking = true;
    try {
      for (const { id } of await rows(
        "select id from portfolio_apps where data->'design'->>'autoStore'='true'",
      )) {
        try {
          const a = await get(id);
          if (!a.pkg || Date.now() - Date.parse(a.store?.updated) < 86400000)
            continue;
          const store = await storeInfo(a.pkg);
          await rows(
            "update portfolio_apps set data=jsonb_set(data,'{store}',$1::jsonb) where id=$2 and data->>'pkg'=$3",
            [JSON.stringify(store), id, a.pkg],
          );
        } catch (e) {
          console.error("Play refresh failed for", id, e.message);
        }
      }
    } finally {
      checking = false;
    }
  }
  const refresh = () =>
    syncStore().catch((e) => console.error("Play refresh failed:", e.message));
  setInterval(refresh, 3600000).unref();
  setTimeout(refresh, 5000).unref();
  return { versions };
}
