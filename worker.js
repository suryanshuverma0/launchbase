import { trackerResponse } from "./shared-tracker.js";
import { timingSafeEqual } from "node:crypto";
import { sendLink } from "./email-reset.js";
import { DurableObject } from "cloudflare:workers";
import { authorize } from "./auth";
import { cloud, cloudEvents } from "./cloud";
import { snippet } from "./site";
import { searchReport } from "./search";
import { gaReport } from "./ga";
import { playReport } from "./play";
const json = (data, status = 200, extra = {}) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...extra,
    },
  });
const error = (message, status = 400) => json({ error: message }, status);
const cookie = (val, seconds) => ({
  "Set-Cookie":
    "__Host-lb=" +
    val +
    "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" +
    seconds,
});
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/tracker.js" && req.method === "GET")
      return env.REGISTRY.getByName("owner").fetch(req);
    if (!url.pathname.startsWith("/api/")) {
      const asset = await env.ASSETS.fetch(req);
      const response = new Response(asset.body, asset);
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      response.headers.set(
        "Content-Security-Policy",
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
      );
      response.headers.set("Referrer-Policy", "no-referrer");
      return response;
    }
    if (
      req.headers.get("X-Portfolio") !== "local" ||
      (req.headers.get("origin") && req.headers.get("origin") !== url.origin)
    )
      return error("Forbidden", 403);
    if (!env.ADMIN_PASSWORD || !env.LAUNCHBASE_READ || !env.SUPABASE_URL)
      return error("Setup incomplete", 503);
    try {
      return await env.REGISTRY.getByName("owner").fetch(req);
    } catch {
      return error("Dashboard temporarily unavailable", 503);
    }
  },
};
export class Registry extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = ctx.storage;
    ctx.blockConcurrencyWhile(async () => {
      this.paused = !!(await this.store.get("paused"));
      this.sites = await this.store.get("sites");
      if (!this.sites) {
        this.sites = JSON.parse(env.INITIAL_SITES || "[]");
        await this.store.put("sites", this.sites);
      }
    });
  }
  async fetch(req) {
    const { pathname, searchParams } = new URL(req.url);
    const [, , action, id] = pathname.split("/");
    if (pathname === "/tracker.js")
      return trackerResponse(req, this.paused ? [] : this.sites);
    if (pathname === "/api/deploy-site" && req.method === "POST") {
      const expected = this.env.PAGES_REGISTER,
        actual = req.headers.get("Authorization") || "";
      if (
        !expected ||
        Buffer.byteLength(actual) !== Buffer.byteLength(expected) ||
        !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))
      )
        return error("Forbidden", 403);
      const { domain, name, pkg } = await req.json();
      if (
        !/^[a-z0-9-]{1,63}\.pages\.dev$/.test(domain) ||
        typeof name !== "string" ||
        !name.trim() ||
        name.length > 100 ||
        typeof pkg !== "string" ||
        (pkg && !/^[\w]+(\.[\w]+)+$/.test(pkg))
      )
        return error("Invalid project");
      return this.ctx.blockConcurrencyWhile(async () => {
        const prior = this.sites.find((a) => a.domain === domain);
        const site = prior || {
          domain,
          name,
          pkg,
          category: pkg ? "Android app" : "Website",
          property: "",
          id: crypto.randomUUID(),
        };
        await cloud("register", [site.id]);
        if (!prior) {
          const next = [site, ...this.sites];
          await this.store.put("sites", next);
          this.sites = next;
        }
        return json({ id: site.id, domain, created: !prior });
      });
    }
    const sid = req.headers
      .get("Cookie")
      ?.match(/(?:^|; )__Host-lb=([a-f0-9-]{36})(?:;|$)/)?.[1];
    const active = async () =>
      ((await this.store.get("sessions")) || []).filter(
        (s) => s.end > Date.now(),
      );
    const post = req.method === "POST";
    if (action === "forgot" && post) {
      return this.ctx.blockConcurrencyWhile(async () => {
        const message = await sendLink(
          this.store,
          this.env,
          new URL(req.url).origin + "/",
        );
        return message ? error(message) : json({ sent: true });
      });
    }
    if ((action === "login" || action === "reset") && post) {
      if (Number(req.headers.get("content-length")) > 2048)
        return error("Invalid input");
      const { password, code } = await req.json();
      return this.ctx.blockConcurrencyWhile(async () => {
        const message = await authorize(
          { store: this.store, env: this.env },
          action,
          password,
          code,
          req.headers.get("CF-Connecting-IP") || "local",
        );
        if (message) return error(message, action === "login" ? 401 : 400);
        if (action === "reset") return json({}, 200, cookie("", 0));
        const sessions = await active();
        const key = crypto.randomUUID();
        await this.store.put("sessions", [
          ...sessions.slice(-9),
          { key, end: Date.now() + 7 * 86400000 },
        ]);
        return json({}, 200, cookie(key, 604800));
      });
    }
    const sessions = await active();
    if (!sid || !sessions.some((s) => s.key === sid))
      return error("Sign in required", 401);
    if (action === "logout" && post) {
      await this.ctx.blockConcurrencyWhile(async () =>
        this.store.put(
          "sessions",
          (await active()).filter((s) => s.key !== sid),
        ),
      );
      return json({}, 200, cookie("", 0));
    }
    try {
      if (action === "tracking" && post) {
        const { paused } = await req.json();
        if (typeof paused !== "boolean") return error("Invalid setting");
        await this.store.put("paused", paused);
        this.paused = paused;
        return json({ paused });
      }
      if (action === "state") {
        const days = +searchParams.get("days"),
          n = [7, 30, 90].includes(days) ? days : 30;
        const apps = this.sites;
        const events = await cloudEvents(
          apps.map((a) => a.id),
          n,
        );
        return json({
          apps,
          events,
          tracking: true,
          cloud: true,
          hosted: true,
          paused: this.paused,
          google: !!this.env.GOOGLE_SERVICE_ACCOUNT,
          play: !!this.env.PLAY_REPORT_BUCKET,
        });
      }
      if (action === "apps" && post) {
        const x = await req.json();
        let domain;
        try {
          const u = new URL(
            /^https?:\/\//i.test(x.url) ? x.url : "https://" + x.url,
          );
          if (!u.username && !u.password && !u.port) domain = u.hostname;
        } catch {}
        if (!domain || !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain))
          return error("Enter a valid domain");
        if (
          !x.name?.trim() ||
          x.name.length > 100 ||
          !["Website", "Product", "Android app"].includes(x.category) ||
          (x.pkg && !/^[\w]+(\.[\w]+)+$/.test(x.pkg)) ||
          (x.property && !/^\d+$/.test(x.property))
        )
          return error("Check the website name, type and optional IDs");
        const a = {
          id: x.id || crypto.randomUUID(),
          name: x.name.trim(),
          domain,
          category: x.category,
          pkg: x.pkg || "",
          property: x.property || "",
        };
        return await this.ctx.blockConcurrencyWhile(async () => {
          if (x.id && !this.sites.some((s) => s.id === x.id))
            return error("Website not found", 404);
          if (this.sites.some((s) => s.domain === domain && s.id !== a.id))
            return error("Domain already exists");
          await cloud("register", [a.id]);
          const next = [a, ...this.sites.filter((s) => s.id !== a.id)];
          await this.store.put("sites", next);
          this.sites = next;
          return json(a);
        });
      }
      const a = this.sites.find((s) => s.id === id);
      if (!a) return error("Website not found", 404);
      if (action === "apps" && req.method === "DELETE") {
        return await this.ctx.blockConcurrencyWhile(async () => {
          await cloud("remove", [id]);
          const next = this.sites.filter((s) => s.id !== id);
          await this.store.put("sites", next);
          this.sites = next;
          return json({});
        });
      }
      if (action === "snippet") return json({ code: snippet(id, "") });
      if (!this.env.GOOGLE_SERVICE_ACCOUNT)
        return error("Connect your Google service account first");
      const credentials = JSON.parse(this.env.GOOGLE_SERVICE_ACCOUNT);
      if (action === "search") return json(await searchReport(a, credentials));
      if (action === "play" && a.pkg)
        return json(await playReport(a.pkg, credentials));
      if (action === "ga" && a.property)
        return json(await gaReport(a, credentials));
      return error("Report unavailable", 404);
    } catch {
      return error(
        ["play", "ga", "search"].includes(action)
          ? "Check Google account access and report settings."
          : "Could not sync Supabase. Please retry.",
        502,
      );
    }
  }
}
