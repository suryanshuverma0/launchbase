import { verifyLink } from "./email-reset.js";
import { timingSafeEqual, createHash } from "node:crypto";
const hash = (x) => createHash("sha256").update(x).digest("hex");
async function derive(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return Buffer.from(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: new TextEncoder().encode(salt),
        iterations: 100000,
        hash: "SHA-256",
      },
      key,
      256,
    ),
  ).toString("hex");
}
export async function authorize({ store, env }, action, password, code, ip) {
  if (typeof password !== "string" || password.length > 128)
    return "Check the password length.";
  const now = Date.now();
  const attempts = ((await store.get("attempts")) || []).filter(
    (x) => x.time > now - 300000,
  );
  const bucket = hash(ip + action);
  if (attempts.filter((a) => a.bucket === bucket).length >= 8)
    return "Too many attempts. Try again in five minutes.";
  async function reject(message) {
    await store.put("attempts", [
      ...attempts.slice(-255),
      { time: now, bucket },
    ]);
    return message;
  }
  const saved = await store.get("credential");
  if (action === "reset") {
    if (password.trim().length < 15) return "Use at least 15 characters.";
    const invalid = await verifyLink(store, env, code);
    if (invalid) return reject(invalid);
    const salt = crypto.randomUUID();
    const value = await derive(password, salt);
    await store.put({
      credential: { salt, value },
      mail: { sent: 0 },
      sessions: [],
      attempts: [],
    });
    return null;
  }
  const input = saved ? await derive(password, saved.salt) : hash(password);
  const expected = saved ? saved.value : hash(env.ADMIN_PASSWORD);
  if (!timingSafeEqual(Buffer.from(input), Buffer.from(expected)))
    return reject("Incorrect password");
  return null;
}
