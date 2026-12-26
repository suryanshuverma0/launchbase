import { randomBytes, createHash } from "node:crypto";
const invalid = "This link expired or was already used. Request a new email.";
function request(env, path, body, token) {
  return fetch(env.SUPABASE_URL + "/auth/v1/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
    redirect: "manual",
  });
}
export async function sendLink(store, env, root) {
  if (!env.OWNER_EMAIL) return "Email recovery is unavailable.";
  const prior = await store.get("mail");
  if (prior?.sent > Date.now() - 120000)
    return "A link was sent recently. Check your inbox or try again in two minutes.";
  const verifier = randomBytes(48).toString("base64url");
  const r = await request(env, "otp?redirect_to=" + encodeURIComponent(root), {
    email: env.OWNER_EMAIL,
    create_user: true,
    code_challenge_method: "s256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  if (!r.ok)
    return r.status === 429
      ? "Email limit reached. Check your inbox or try again later."
      : "Could not send the reset email. Try again later.";
  await store.put("mail", { sent: Date.now(), verifier });
  return null;
}
export async function verifyLink(store, env, code) {
  const mail = await store.get("mail");
  if (
    !env.OWNER_EMAIL ||
    typeof code !== "string" ||
    !/^[-a-zA-Z0-9_]{32,128}$/.test(code) ||
    !mail?.verifier ||
    Date.now() - mail.sent > 900000
  )
    return invalid;
  const r = await request(env, "token?grant_type=pkce", {
    auth_code: code,
    code_verifier: mail.verifier,
  });
  if (!r.ok) return invalid;
  const result = await r.json();
  if (
    !result.access_token ||
    !result.user?.email_confirmed_at ||
    result.user.email?.toLowerCase() !== env.OWNER_EMAIL.toLowerCase()
  )
    return invalid;
  await request(env, "logout?scope=local", {}, result.access_token).catch(
    () => {},
  );
  return null;
}
