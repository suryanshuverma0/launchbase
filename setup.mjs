// Creates your own online dashboard: Supabase stores the visits, Cloudflare shows them.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { spawnSync } from "node:child_process";
const root = path.dirname(fileURLToPath(import.meta.url));
process.chdir(root);
const wrangler = (args, options = {}) =>
  spawnSync(path.join(root, "node_modules/.bin/wrangler"), args, {
    encoding: "utf8",
    ...options,
  });
const secret = () => randomBytes(24).toString("base64url");
const write = (file, text) => fs.writeFileSync(file, text, { mode: 0o600 });
const stop = (message) => {
  console.error("\n" + message);
  process.exit(1);
};
const envFile = ".env.launchbase";
const saved = fs.existsSync(envFile)
  ? Object.fromEntries(
      fs
        .readFileSync(envFile, "utf8")
        .split("\n")
        .filter((line) => line.includes("="))
        .map((line) => [
          line.slice(0, line.indexOf("=")),
          line.slice(line.indexOf("=") + 1),
        ]),
    )
  : {};
if (saved.LAUNCHBASE_URL)
  stop("Your dashboard is already set up: " + saved.LAUNCHBASE_URL);
const ask = createInterface({ input: process.stdin, output: process.stdout });
console.log(
  "\nLaunchbase setup. You need a free Supabase project and a free Cloudflare account.\n",
);
if (/not authenticated/i.test(wrangler(["whoami"]).stdout || "")) {
  console.log("Sign in to Cloudflare in the browser window that opens.");
  if (wrangler(["login"], { stdio: "inherit" }).status)
    stop("Cloudflare sign-in did not finish. Run npm run setup again.");
}
const config = { ...saved };
// Later runs continue with the same private token, so the SQL already used stays valid.
if (!config.SUPABASE_URL) {
  config.SUPABASE_URL = (
    await ask.question("Supabase project URL (https://….supabase.co): ")
  )
    .trim()
    .replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(config.SUPABASE_URL))
    stop("That is not a Supabase project URL.");
  config.SUPABASE_PUBLISHABLE_KEY = (
    await ask.question("Supabase publishable key (sb_publishable_…): ")
  ).trim();
  if (!config.SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_"))
    stop("Use the publishable key. Never use the secret key here.");
}
config.LAUNCHBASE_READ ||= secret();
const save = () =>
  write(
    envFile,
    Object.entries(config)
      .map(([k, v]) => k + "=" + v)
      .join("\n") + "\n",
  );
save();
fs.mkdirSync(".data", { recursive: true });
write(
  ".data/supabase-setup.sql",
  fs
    .readFileSync("cloud.sql", "utf8")
    .replace(
      "__TOKEN_HASH__",
      createHash("sha256").update(config.LAUNCHBASE_READ).digest("hex"),
    ),
);
console.log(
  "\nOpen the SQL Editor in Supabase, paste everything from\n  " +
    path.join(root, ".data/supabase-setup.sql") +
    "\nand select Run.",
);
await ask.question("Press Enter when Supabase says it succeeded. ");
Object.assign(process.env, config);
const { cloud } = await import("./cloud.js");
await cloud("report", []).catch((e) =>
  stop(e.message + ". Check that the SQL ran, then run npm run setup again."),
);
const email = (
  await ask.question("Email for password resets (optional, Enter to skip): ")
).trim();
ask.close();
const passwordFile = ".data/Launchbase-password.txt";
if (!fs.existsSync(passwordFile)) write(passwordFile, secret() + "\n");
const registerFile = ".worker-secrets-register.json";
if (!fs.existsSync(registerFile))
  write(registerFile, JSON.stringify({ PAGES_REGISTER: secret() }));
write(
  ".worker-secrets.json",
  JSON.stringify({
    SUPABASE_URL: config.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: config.SUPABASE_PUBLISHABLE_KEY,
    LAUNCHBASE_READ: config.LAUNCHBASE_READ,
    ADMIN_PASSWORD: fs.readFileSync(passwordFile, "utf8").trim(),
    ...JSON.parse(fs.readFileSync(registerFile, "utf8")),
    ...(email ? { OWNER_EMAIL: email } : {}),
  }),
);
console.log("\nPutting your dashboard online…");
const { build } = await import("vite");
await build({ logLevel: "error" });
const deployed = wrangler(["deploy", "--secrets-file", ".worker-secrets.json"]);
const address = (deployed.stdout || "").match(
  /https:\/\/[a-z0-9.-]+\.workers\.dev/,
)?.[0];
if (deployed.status || !address)
  stop((deployed.stdout + deployed.stderr).slice(-1500));
config.LAUNCHBASE_URL = address;
save();
console.log(
  "\nDone. Your dashboard: " +
    address +
    "\nYour password is in " +
    path.join(root, passwordFile) +
    "\nRestart Launchbase to connect it.",
);
