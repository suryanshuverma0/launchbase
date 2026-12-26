import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dashboard } from "./cloud.js";
const root = path.dirname(fileURLToPath(import.meta.url));
const run = promisify(execFile);
export async function wrangler(args) {
  // An empty folder, so the dashboard's own wrangler.jsonc is never deployed by mistake.
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "launchbase-publish-"));
  try {
    const { stdout, stderr } = await run(
      path.join(root, "node_modules/.bin/wrangler"),
      // --force keeps new websites on Cloudflare Pages. Without it, wrangler may switch to a
      // Workers address when an AI assistant started the app. It never replaces a project.
      ["pages", ...args, ...(args[1] === "list" ? [] : ["--force"])],
      {
        cwd,
        timeout: 180000,
        maxBuffer: 8000000,
        env: { ...process.env, CI: "true", WRANGLER_HIDE_BANNER: "true" },
      },
    );
    return stdout + stderr;
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}
// Adds the address to the online dashboard so its visits are counted. Repeat calls return the same ID.
export async function registerSite(site) {
  const file = path.join(root, ".worker-secrets-register.json");
  if (!fs.existsSync(file))
    throw Error("The analytics registration key is missing on this computer.");
  const { PAGES_REGISTER } = JSON.parse(fs.readFileSync(file, "utf8"));
  const r = await fetch(dashboard() + "/api/deploy-site", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      "content-type": "application/json",
      "x-portfolio": "local",
      Authorization: PAGES_REGISTER,
    },
    body: JSON.stringify(site),
  });
  if (!r.ok)
    throw Error("Analytics could not register this site (" + r.status + ")");
  return r.json();
}
