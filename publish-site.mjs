import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { load } from "cheerio";
import { dashboard } from "./cloud.js";
const root = path.dirname(fileURLToPath(import.meta.url));
if (fs.existsSync(path.join(root, ".env.launchbase")))
  process.loadEnvFile(path.join(root, ".env.launchbase"));
const base = dashboard();
if (!base) throw Error("Create your online dashboard first: npm run setup");
const [folder, option] = process.argv.slice(2);
if (!folder || !["--setup", "--check", undefined].includes(option))
  throw Error("Use npm run publish:site -- folder");
const source = path.resolve(folder);
const config = ["wrangler.jsonc", "wrangler.json", "wrangler.toml"]
  .map((f) => path.join(source, f))
  .find((f) => fs.existsSync(f));
if (!config) throw Error("Provide a Cloudflare Pages project directory");
const raw = fs.readFileSync(config, "utf8");
const project = raw.match(
  /^\s*(?:\{\s*)?["']?name["']?\s*[:=]\s*["']([a-z0-9-]+)["']/m,
)?.[1];
if (!project || !fs.existsSync(path.join(source, "public/index.html")))
  throw Error("Expected a named Pages project with public/index.html");
const domain = project + ".pages.dev";
const home = load(
  fs.readFileSync(path.join(source, "public/index.html"), "utf8"),
);
const pkg =
  home('a[href*="play.google.com/store/apps/details"]')
    .first()
    .attr("href")
    ?.match(/[?&]id=([\w.]+)/)?.[1] || "";
const name = (
  home("title")
    .text()
    .trim()
    .split(/ [–—|\-] /)[0]
    .replace(/ App for Android$/, "") || project
).slice(0, 100);
const tag =
  '<script defer crossorigin="anonymous" src="' +
  base +
  '/tracker.js"></script>';
function install(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, f.name);
    if (f.isSymbolicLink()) throw Error("Cannot publish symlink " + file);
    if (f.isDirectory()) {
      install(file);
      continue;
    }
    if (!f.name.endsWith(".html") || f.name === "404.html") continue;
    const src = fs.readFileSync(file, "utf8");
    if (src.includes(tag)) continue;
    if (src.includes("portfolio_track") || src.includes(base + "/tracker.js"))
      throw Error("Existing tracker in " + file);
    const updated = src.replace(/<\/head>/i, tag + "\n  </head>");
    if (src === updated) throw Error("Missing head in " + file);
    fs.writeFileSync(file, updated);
  }
}
console.log({ name, domain, pkg });
if (option === "--check") process.exit(0);
const { PAGES_REGISTER } = JSON.parse(
  fs.readFileSync(path.join(root, ".worker-secrets-register.json"), "utf8"),
);
const response = await fetch(base + "/api/deploy-site", {
  method: "POST",
  redirect: "error",
  headers: {
    "content-type": "application/json",
    "x-portfolio": "local",
    Authorization: PAGES_REGISTER,
  },
  body: JSON.stringify({ domain, pkg, name }),
});
if (!response.ok)
  throw Error("Could not register " + domain + " " + response.status);
const site = await response.json();
console.log(site);
const tracker = await fetch(base + "/tracker.js", {
  headers: { Origin: "https://" + domain },
});
const code = await tracker.text();
if (
  !tracker.ok ||
  !code.includes(site.id) ||
  !code.includes("supabase.co/rest/v1/rpc/portfolio_track")
)
  throw Error("Tracking configuration missing");
new Function(code);
install(path.join(source, "public"));
if (option === "--setup") process.exit(0);
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "launchbase-pages-"));
try {
  for (const file of ["public", "functions", path.basename(config)])
    if (fs.existsSync(path.join(source, file)))
      fs.cpSync(path.join(source, file), path.join(stage, file), {
        recursive: true,
      });
  execFileSync(
    path.join(root, "node_modules/.bin/wrangler"),
    [
      "pages",
      "deploy",
      "public",
      "--project-name",
      project,
      "--branch",
      "main",
    ],
    {
      cwd: stage,
      stdio: "inherit",
      env: { ...process.env, WRANGLER_HIDE_BANNER: "true" },
    },
  );
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
