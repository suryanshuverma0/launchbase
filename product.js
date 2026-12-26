// Read a real product from a Play listing, GitHub project, website or local folder.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { load } from "cheerio";
import { fetchPage } from "./workspace.js";
import { screenshot } from "./browser.js";

export const isPackage = (s) => /^[a-zA-Z0-9_]+(\.\w+)+$/.test(s);
export function sourceType(input) {
  const s = String(input || "").trim();
  if (/^(~|\/)/.test(s)) return { type: "folder", value: s };
  if (/^[\w]+(\.[\w]+){2,}$/.test(s) && !/^www\./.test(s))
    return { type: "play", value: s };
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
  } catch {}
  if (!u || !u.hostname.includes("."))
    throw Error(
      "Paste a Google Play link, a GitHub link, a website address or a folder path",
    );
  if (u.hostname === "play.google.com") {
    const id = u.searchParams.get("id") || "";
    if (!isPackage(id)) throw Error("This Google Play link has no app in it");
    return { type: "play", value: id };
  }
  const repo = u.pathname.match(/^\/([\w.-]+)\/([\w.-]+)/);
  if (u.hostname === "github.com" && repo)
    return {
      type: "github",
      value: repo[1] + "/" + repo[2].replace(/\.git$/, ""),
    };
  u.protocol = "https:";
  return { type: "website", value: u.href };
}
export async function picture(input, size = 1400) {
  // The first frame of an animated demo is often empty, so use a later one.
  const { pages = 1 } = await sharp(input).metadata();
  return (
    "data:image/webp;base64," +
    (
      await sharp(input, {
        limitInputPixels: 60000000,
        page: Math.floor((pages - 1) * 0.75),
      })
        .resize({
          width: size,
          height: size,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toBuffer()
    ).toString("base64")
  );
}
// Browsers can block pictures hotlinked from Google Play, so websites keep their own copies.
export async function localize(
  x,
  load = async (url) => picture(await get(url, "buffer")),
) {
  const address = /https:\/\/play-lh\.googleusercontent\.com\/[\w\-./=~%]+/g;
  const text = JSON.stringify(x);
  const urls = new Set(text.match(address));
  const copies = await Promise.all(
    [...urls].map(async (url) => [url, await optional(load(url), "Picture")]),
  );
  const done = new Map(copies);
  return JSON.parse(text.replace(address, (url) => done.get(url) || url));
}
export function readable(markdown) {
  const $ = load(
    String(markdown || "")
      .replace(/```[\s\S]*?```/g, (code) => (code.length > 400 ? "" : code))
      // Table of contents entries are links, not features.
      .replace(/^\s*(?:[-*]|\d+\.)\s*\[[^\]]*\]\(#[^)]*\)\s*$/gm, "")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"),
    null,
    false,
  );
  return $.root()
    .text()
    .replace(/^\s*[|:\s-]+$/gm, "")
    .replace(/[*_`]{1,3}/g, "")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}
export function bullets(text) {
  return String(text || "")
    .split("\n")
    .map((l) => l.match(/^\s*(?:[✓✔•]|[-*]\s|\d+\.\s)\s*(.{8,140})$/)?.[1])
    .filter(Boolean)
    .map((s) => s.replace(/[*_`]/g, "").trim())
    .slice(0, 6);
}
// Only a section about features counts. Other README lists may describe setup or competitors.
export function readmeFeatures(markdown) {
  const parts = String(markdown || "").split(/^#{2,3}\s+/m);
  const section = parts.find((t) =>
    /^[^\n]*(features|what it (does|checks)|highlights|capabilities)/i.test(t),
  );
  return section ? bullets(readable(section)) : [];
}
const lines = (facts) =>
  Object.entries(facts)
    .filter(([, v]) => v)
    .map(([k, v]) => k + " | " + String(v).replace(/[|\n]/g, " ").slice(0, 80))
    .join("\n");
const secure = (s) => (/^https:\/\//.test(s || "") ? s : "");
const day = (d) => {
  const t = new Date(d);
  return d && !isNaN(t)
    ? t.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
};

async function play(pkg) {
  let info;
  try {
    const store = (await import("google-play-scraper")).default;
    info = await store.app({ appId: pkg, country: "us", lang: "en" });
  } catch (e) {
    console.error("Play import failed:", e.message);
    throw Error(
      "Google Play did not return this app for the US store. Check the link, or enter the details yourself.",
    );
  }
  return {
    pkg,
    kind: "Android app",
    genre: info.genreId || "",
    name: info.title,
    headline: info.summary,
    summary: info.description.split("\n")[0].slice(0, 380),
    description: info.description,
    features: bullets(info.description),
    shots: info.screenshots.slice(0, 6),
    icon: info.icon,
    link: "https://play.google.com/store/apps/details?id=" + pkg,
    action: "Get it on Google Play",
    store: {
      rating: info.score?.toFixed(1),
      version: info.version,
      notes: info.recentChanges?.slice(0, 600),
    },
    facts: lines({
      Developer: info.developer,
      Rating: info.score && info.score.toFixed(1) + " ★",
      Installs: info.minInstalls >= 100 && info.installs,
      Price: info.free ? "Free" : info.priceText,
      Category: info.genre,
      Version: info.version,
      Updated: day(info.updated),
    }),
  };
}
async function get(url, type = "json", limit = 6000000) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(15000),
    headers: { "User-Agent": "website-builder" },
  });
  if (!r.ok)
    throw Error(
      "Could not read " + new URL(url).hostname + " (" + r.status + ")",
    );
  if (Number(r.headers.get("content-length")) > limit)
    throw Error("File too large");
  return type === "buffer" ? Buffer.from(await r.arrayBuffer()) : r[type]();
}
const optional = (promise, label) =>
  promise.catch((e) => {
    console.error(label + " skipped:", e.message);
    return null;
  });
export function readmeImages(readme) {
  const urls = [
    ...String(readme).matchAll(/!\[[^\]]*\]\(\s*([^)\s]+)/g),
    ...String(readme).matchAll(/<img[^>]+src=["']([^"']+)/g),
  ].map((m) => m[1]);
  return [...new Set(urls)].filter(
    (u) => !/shields\.io|badge|star-history|contrib\.rocks/i.test(u),
  );
}
async function github(repo) {
  const info = await get("https://api.github.com/repos/" + repo);
  const raw = "https://raw.githubusercontent.com/" + repo + "/HEAD/";
  const [readme, manifest, nested] = await Promise.all([
    optional(get(raw + "README.md", "text"), "README"),
    optional(get(raw + ".claude-plugin/plugin.json"), "Plugin details"),
    optional(get(raw + "plugin/.claude-plugin/plugin.json"), "Plugin details"),
  ]);
  const plugin = manifest || nested;
  const home = secure(info.homepage);
  const [images, site] = await Promise.all([
    Promise.all(
      readmeImages(readme)
        .slice(0, 6)
        .map(
          (u) =>
            new URL(
              u.replace(
                "github.com/" + repo + "/blob/",
                "raw.githubusercontent.com/" + repo + "/",
              ),
              raw,
            ),
        )
        .filter((u) => /(^|\.)githubusercontent\.com$/.test(u.hostname))
        .map((u) =>
          optional(
            get(u, "buffer").then((b) => picture(b)),
            "Image",
          ),
        ),
    ),
    home ? optional(website(home), "Product website") : null,
  ]);
  return {
    kind: plugin ? "Plugin" : "Open source project",
    name: plugin?.displayName || info.name,
    headline:
      plugin?.description?.split(/[.:]/)[0] || info.description || info.name,
    summary: info.description || plugin?.description || "",
    description: readable(readme) || info.description || "",
    features: readmeFeatures(readme),
    shots: [...images.filter(Boolean), ...(site?.shots || [])].slice(0, 6),
    icon: site?.icon || "",
    link: info.html_url,
    action: "Get it on GitHub",
    facts: lines({
      Developer: info.owner.login,
      Type: plugin ? "Plugin" : info.language,
      Version: plugin?.version,
      License: info.license?.spdx_id !== "NOASSERTION" && info.license?.spdx_id,
      Stars: info.stargazers_count >= 10 && info.stargazers_count,
      Updated: day(info.pushed_at),
    }),
  };
}
async function website(address) {
  const { raw, url } = await fetchPage(new URL(address));
  const $ = load(raw);
  const meta = (n) =>
    $(`meta[property="${n}"],meta[name="${n}"]`).first().attr("content") || "";
  const shot = await screenshot(url.href);
  const title = meta("og:title") || $("title").first().text() || url.hostname;
  const name = meta("og:site_name") || title.split(/\s[|–—·-]\s|:\s/)[0].trim();
  const icons = $(
    'link[rel="apple-touch-icon"],link[rel="icon"],link[rel="shortcut icon"]',
  )
    .toArray()
    .map((el) => $(el).attr("href"));
  let icon = "";
  for (const href of [...icons, "/apple-touch-icon.png"]) {
    if (icon || !href) continue;
    const u = new URL(href, url);
    if (u.origin !== url.origin) continue;
    icon =
      (await optional(
        get(u, "buffer").then((b) => picture(b, 256)),
        "Icon",
      )) || "";
  }
  return {
    kind: "Web app",
    name,
    headline: $("h1").first().text().trim().slice(0, 140) || title,
    summary: meta("description") || meta("og:description"),
    description: shot.text.slice(0, 12000),
    features: shot.points,
    shots: await Promise.all(shot.images.map((b) => picture(b))),
    icon,
    link: url.href,
    action: "Open " + name,
    facts: lines({ Website: url.hostname }),
  };
}
const ignored = new Set([
  "node_modules",
  "dist",
  "build",
  "out",
  "vendor",
  "coverage",
  "test",
  "tests",
]);
export function folderImages(root) {
  const found = [];
  (function walk(dir, depth) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, f.name);
      if (f.isDirectory()) {
        if (
          depth < 4 &&
          !ignored.has(f.name) &&
          (!f.name.startsWith(".") || f.name === ".claude-plugin")
        )
          walk(file, depth + 1);
      } else if (f.isFile() && /\.(png|jpe?g|webp|svg)$/i.test(f.name)) {
        const { size } = fs.statSync(file);
        if (size < 12000000) found.push(file);
      }
    }
  })(root, 0);
  const name = (f) => path.basename(f).toLowerCase();
  const icon = found.find((f) =>
    /^(icon|logo|app-?icon|play-icon)/.test(name(f)),
  );
  const score = (f) =>
    [/screen/, /cover|preview|hero/, /demo|og|banner|feature/].findIndex((r) =>
      r.test(name(f)),
    );
  const shots = found
    .filter((f) => score(f) >= 0 && !/icon|logo/.test(name(f)))
    .sort((a, b) => score(a) - score(b) || a.localeCompare(b));
  // A frame sequence says little per picture, so sample it evenly.
  const frames = found.filter((f) => /^\d+\./.test(name(f)));
  const step = Math.max(1, Math.floor(frames.length / 3));
  return {
    icon,
    shots: [...shots, ...frames.filter((_, i) => i % step === step - 1)].slice(
      0,
      6,
    ),
  };
}
async function folder(input) {
  const root = path.resolve(input.replace(/^~(?=\/|$)/, os.homedir()));
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory())
    throw Error("This folder does not exist on this computer");
  if ([os.homedir(), "/"].includes(root))
    throw Error("Choose the folder of one product");
  const read = (f) => {
    const file = path.join(root, f);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  };
  const json = (f) => {
    const s = read(f);
    if (!s) return;
    try {
      return JSON.parse(s);
    } catch {
      throw Error("Could not read " + f + " in this folder");
    }
  };
  const readme = read("README.md") || read("readme.md");
  const plugin =
    json(".claude-plugin/plugin.json") ||
    json("plugin/.claude-plugin/plugin.json");
  const pack = json("package.json");
  if (!readme && !plugin && !pack)
    throw Error("No README.md, package.json or plugin details in this folder");
  const pics = folderImages(root);
  const about = plugin || pack || {};
  const link =
    secure(about.homepage) ||
    secure(
      String(about.repository?.url || about.repository || "").replace(
        /^git\+/,
        "",
      ),
    );
  const text = readable(readme);
  const title = readme.match(/^#\s+(.+)$/m)?.[1];
  return {
    kind: plugin ? "Plugin" : "Digital product",
    name:
      about.displayName ||
      readable(title || "") ||
      about.name ||
      path.basename(root),
    headline:
      about.description?.split(/[.:]/)[0] ||
      readable(title || "") ||
      path.basename(root),
    summary:
      about.description || text.split("\n\n").find((p) => p.length > 60) || "",
    description: text || about.description || "",
    features: readmeFeatures(readme),
    shots: (
      await Promise.all(pics.shots.map((f) => optional(picture(f), "Image")))
    ).filter(Boolean),
    icon: pics.icon
      ? (await optional(picture(pics.icon, 256), "Icon")) || ""
      : "",
    link,
    action: /github\.com/.test(link)
      ? "Get it on GitHub"
      : link
        ? "Get started"
        : "",
    facts: lines({
      Developer:
        about.author?.name ||
        (typeof about.author === "string" ? about.author : ""),
      Type: plugin ? "Plugin" : "",
      Version: about.version,
      License: about.license,
    }),
  };
}
export async function readProduct(input) {
  const { type, value } = sourceType(input);
  const x = await localize(
    await { play, github, website, folder }[type](value),
  );
  return {
    pkg: "",
    genre: "",
    store: null,
    ...x,
    source: String(input).trim().slice(0, 500),
    name: x.name.trim().slice(0, 100),
    summary: String(x.summary || "").slice(0, 380),
    headline: String(x.headline || x.name).slice(0, 200),
    description: String(x.description || "").slice(0, 12000),
  };
}
