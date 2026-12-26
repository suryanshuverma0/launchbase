import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import sharp from "sharp";
const run = promisify(execFile);
const vars = () =>
  Object.fromEntries(
    [
      "HOME",
      "PATH",
      "USER",
      "LANG",
      "XDG_RUNTIME_DIR",
      "DISPLAY",
      "DBUS_SESSION_BUS_ADDRESS",
      "WAYLAND_DISPLAY",
    ].map((k) => [k, process.env[k]]),
  );
// Gemini subscriptions work through Google's Antigravity command, agy.
const checks = {
  claude: ["auth", "status"],
  codex: ["login", "status"],
  agy: ["login", "--status"],
};
const signIn = {
  claude: ["auth", "login"],
  codex: ["login"],
  agy: ["login"],
};
async function status(name) {
  try {
    const { stdout, stderr } = await run(name, checks[name], {
      env: vars(),
      timeout: 7000,
    });
    if (name === "agy")
      return { installed: true, connected: true, plan: "Gemini" };
    if (name === "claude") {
      const a = JSON.parse(stdout);
      return {
        installed: true,
        connected: a.authMethod === "claude.ai" && a.loggedIn,
        plan: a.subscriptionType || "Claude",
      };
    }
    return {
      installed: true,
      connected: /ChatGPT/i.test(stdout + stderr),
      plan: "ChatGPT",
    };
  } catch (e) {
    return { installed: e.code !== "ENOENT", connected: false };
  }
}
export function accounts(app) {
  app.get("/api/accounts", async (req, res) => {
    const [codex, claude, agy] = await Promise.all([
      status("codex"),
      status("claude"),
      status("agy"),
    ]);
    res.json({ codex, claude, agy });
  });
  app.post("/api/connect/:name", async (req, res) => {
    const name = req.params.name;
    if (!Object.hasOwn(signIn, name)) return res.sendStatus(400);
    const state = await status(name);
    if (state.connected) return res.json(state);
    if (!state.installed) throw Error("Install " + name + " first.");
    const child = spawn(
      "/usr/bin/x-terminal-emulator",
      ["--", name, ...signIn[name]],
      { detached: true, stdio: "ignore", env: vars() },
    );
    await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("spawn", resolve);
    });
    child.unref();
    res.json({ pending: true });
  });
}
async function loadImage(src) {
  let buf;
  if (/^data:image\/(?:png|jpeg|webp);base64,/.test(src))
    buf = Buffer.from(src.split(",")[1], "base64");
  else {
    const u = new URL(src);
    if (u.origin !== "https://play-lh.googleusercontent.com") return;
    const r = await fetch(u, {
      signal: AbortSignal.timeout(8500),
      redirect: "error",
    });
    if (!r.ok || Number(r.headers.get("content-length")) > 6000000) return;
    buf = Buffer.from(await r.arrayBuffer());
  }
  return sharp(buf, { limitInputPixels: 18000000 })
    .resize({
      width: 620,
      height: 1160,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85 })
    .toBuffer();
}
export async function generatePersonal(
  provider,
  prompt,
  shots,
  cwd,
  flow = [],
) {
  const claude = provider === "Claude",
    gemini = provider === "Gemini",
    bin = claude ? "claude" : gemini ? "agy" : "codex";
  if (!(await status(bin)).connected)
    throw Error("Sign in to " + provider + " under AI accounts first.");
  const imgs = await Promise.all(
    [...shots.slice(0, 6), ...flow.slice(0, 5)].map((s) =>
      loadImage(s).catch(() => null),
    ),
  );
  const files = [];
  const content = [];
  imgs.forEach((buf, i) => {
    if (!buf) return;
    const label =
      i < shots.length ? "screen-" + i : "walkthrough-" + (i - shots.length);
    const path = cwd + "/" + label + ".jpg";
    fs.writeFileSync(path, buf);
    files.push("-i", path);
    content.push(
      { type: "text", text: i < shots.length ? "{{image" + i + "}}" : label },
      {
        type: "image",
        source: {
          type: "base64",
          media_type: "image/jpeg",
          data: buf.toString("base64"),
        },
      },
    );
  });
  if (imgs.some((x) => !x))
    throw Error(
      "Unable to read the screenshots. Re-upload them before generating.",
    );
  const names = files.filter((f) => f !== "-i").map((f) => f.split("/").at(-1));
  const args = gemini
    ? [
        "-p",
        (names.length
          ? "Before anything else, open and look at these picture files in the current folder, in this order: " +
            names.join(", ") +
            ". These are the attached pictures. Do not create or change files. Reply in the message only.\n\n"
          : "") + prompt,
        "--output-format",
        "json",
        "--sandbox",
      ]
    : claude
      ? [
          "-p",
          "--tools",
          "",
          "--strict-mcp-config",
          "--no-session-persistence",
          "--input-format",
          "stream-json",
          "--output-format",
          "stream-json",
          "--verbose",
        ]
      : [
          "exec",
          "--skip-git-repo-check",
          "--ephemeral",
          "-s",
          "read-only",
          ...files,
          "-",
        ];
  const job = run(bin, args, {
    env: vars(),
    cwd,
    timeout: 480000,
    maxBuffer: 8000000,
  });
  job.child.stdin.on("error", () => {});
  job.child.stdin.end(
    claude
      ? JSON.stringify({
          type: "user",
          message: {
            role: "user",
            content: [...content, { type: "text", text: prompt }],
          },
        }) + "\n"
      : gemini
        ? ""
        : prompt,
  );
  const { stdout } = await job.catch((e) => {
    const limit = e.stdout
      ?.split("\n")
      .find(
        (s) =>
          s.includes("hit your weekly limit") ||
          s.includes("hit your session limit"),
      );
    if (limit) {
      const msg =
        limit.match(/You've hit your (weekly|session) limit[^"\\]*/)?.[0] ||
        "Claude usage limit reached.";
      throw Error(msg);
    }
    console.error(bin + " failed:", String(e.stderr || e.message).slice(-2000));
    if (e.killed)
      throw Error(
        provider + " took too long. Your page is unchanged. Try again.",
      );
    if (/out of credits/i.test(e.stderr + e.stdout))
      throw Error(
        provider +
          " is out of credits on your account. Add credits or choose another AI.",
      );
    if (/usage limit|rate limit/i.test(e.stderr + e.stdout))
      throw Error(
        provider +
          " usage limit reached. Try the other AI or wait for the reset.",
      );
    throw Error(
      provider + " could not finish the design. Your page is unchanged.",
    );
  });
  if (gemini) {
    const x = JSON.parse(stdout);
    if (!x.response) throw Error("Gemini could not complete the request.");
    return x.response;
  }
  if (!claude) return stdout;
  const result = stdout
    .trim()
    .split("\n")
    .map((s) => JSON.parse(s))
    .find((e) => e.type === "result");
  if (!result || result.is_error)
    throw Error("Claude could not complete the request.");
  return result.result;
}
